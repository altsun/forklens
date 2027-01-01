"""Synthetic browser acceptance for the Revival Finder; no live GitHub request."""
import argparse
from importlib.util import spec_from_file_location, module_from_spec
import json
from pathlib import Path
import subprocess
from urllib.parse import urlsplit, unquote

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
spec = spec_from_file_location("fixture", Path(__file__).with_name("browser-smoke.py"))
fixtures = module_from_spec(spec)
spec.loader.exec_module(fixtures)


def run(browser, root, viewport, tag, screenshots, changed):
    server = subprocess.Popen(["node", "scripts/serve.mjs", "--port", "0"], cwd=root,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                              creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    context = None
    try:
        line = server.stdout.readline().strip()
        assert line.startswith("ForkLens: http://127.0.0.1:"), line
        local = line.split(" ", 1)[1].rstrip("/")
        u = fixtures.repo("acme/widgets")
        u.update(archived=True, forks_count=6, pushed_at="2025-01-01T00:00:00Z")
        rows = [
            fixtures.fork("popular/widgets", 2, pushed_at="2026-07-01T00:00:00Z", stargazers_count=900),
            fixtures.fork("quiet/widgets", 3, pushed_at="2026-06-30T00:00:00Z", stargazers_count=0),
            fixtures.fork("old/widgets", 4, pushed_at="2026-01-01T00:00:00Z", stargazers_count=999),
            fixtures.fork("unknown/widgets", 5, pushed_at=None),
            fixtures.fork("future/widgets", 6, pushed_at="2026-07-02T00:00:00Z"),
            fixtures.fork("archived/widgets", 7, pushed_at="2026-07-01T00:00:00Z", archived=True),
        ]
        calls, errors, external = [], [], []
        fault = None

        def respond(route, payload, status=200, headers=None):
            values = {"Access-Control-Allow-Origin": local, "Access-Control-Allow-Headers": "accept,x-github-api-version",
                      "Access-Control-Allow-Methods": "GET,OPTIONS", "Access-Control-Expose-Headers": "X-RateLimit-Remaining",
                      "Content-Type": "application/json", "X-RateLimit-Remaining": "42"}
            values.update(headers or {})
            route.fulfill(status=status, headers=values, body=json.dumps(payload))

        def dispatch(route):
            request = route.request
            url = urlsplit(request.url)
            origin = url.scheme + "://" + url.netloc
            if origin == local:
                route.continue_()
                return
            if origin != "https://api.github.com":
                external.append(request.url)
                route.abort()
                return
            if request.method == "OPTIONS":
                respond(route, {})
                return
            assert request.method == "GET"
            assert "authorization" not in request.headers and "cookie" not in request.headers
            path = unquote(url.path)
            calls.append(path)
            if path == "/repos/acme/widgets":
                respond(route, u)
            elif path == "/repos/acme/widgets/forks":
                respond(route, rows)
            elif path in ("/repos/quiet/widgets", "/repos/popular/widgets"):
                picked = rows[1] if "quiet" in path else rows[0]
                if fault == "identity":
                    picked = {**picked, "id": 999}
                respond(route, picked)
            elif path == "/repos/acme/widgets/compare/acme:main...quiet:main":
                if fault == "rate":
                    respond(route, {}, 403, {"X-RateLimit-Remaining": "0"})
                else:
                    respond(route, {"status": "diverged", "ahead_by": 25, "behind_by": 1, "total_commits": 25,
                                    "commits": [{"sha": format(n+1,"040x"), "commit": {"message": "Synthetic change",
                                         "author": {"date": "2026-06-29T00:00:00Z" if n == 0 else None}}} for n in range(20)]})
            elif path == "/repos/acme/widgets/compare/acme:main...popular:main":
                respond(route, {"status": "identical", "ahead_by": 0, "behind_by": 0, "total_commits": 0, "commits": []})
            else:
                external.append(request.url)
                route.abort()

        context = browser.new_context(viewport=viewport)
        context.add_init_script("Date.now=()=>Date.UTC(2026,6,1)")
        context.route("**/*", dispatch)
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(local + "/#repo=acme%2Fwidgets")
        assert calls == []
        page.get_by_role("button", name="Explore forks").click()
        expect(page.locator("#loaded-count")).to_have_text("6 loaded")
        assert len(calls) == 2
        assert page.locator("#sort").input_value() == "promising"
        def order():
            return page.locator("#fork-list li a").all_text_contents()
        if changed:
            page.get_by_label("Sort by").select_option("revival")
            expect(page.locator("#ranking-status")).to_contain_text("Revival Finder")
            assert order() == ["popular/widgets", "quiet/widgets"], order()
            assert len(calls) == 2
            page.get_by_label("Search fork metadata").fill("quiet")
            assert order() == ["quiet/widgets"]
            page.get_by_label("Search fork metadata").fill("")
            assert len(calls) == 2
        if screenshots:
            page.locator("#sort").scroll_into_view_if_needed()
            page.screenshot(path=screenshots / f"{tag}-shortlist.png", full_page=True)
        page.get_by_role("button", name="Compare quiet/widgets").click()
        expect(page.locator("#compare-result")).to_be_visible()
        expect(page.locator("#ahead")).to_have_text("25")
        assert len(calls) == 5
        if changed:
            assert order() == ["quiet/widgets", "popular/widgets"], order()
            expect(page.locator("#fork-list")).to_contain_text("Recent unique commit observed")
            expect(page.locator("#fork-list")).to_contain_text("partial/unknown dates")
            expect(page.locator("#fork-list")).to_contain_text("2026-06-29T00:00:00.000Z")
        if screenshots:
            page.locator("#sort").scroll_into_view_if_needed()
            page.screenshot(path=screenshots / f"{tag}-compared.png", full_page=True)
        if changed:
            page.get_by_role("button", name="Compare popular/widgets").click()
            expect(page.locator("#ahead")).to_have_text("0")
            expect(page.locator("#fork-list")).to_contain_text("No unique commits in observed comparison")
            assert len(calls) == 8
            fault = "rate"
            page.get_by_role("button", name="Compare quiet/widgets").click()
            expect(page.locator("#compare-error")).to_be_visible()
            assert len(calls) == 11
            assert "Recent unique commit observed" not in page.locator("#fork-list").inner_text()
            # Switching modes must never retry or widen the request.
            page.get_by_label("Sort by").select_option("promising")
            page.get_by_label("Sort by").select_option("revival")
            assert len(calls) == 11
            assert order() == ["popular/widgets", "quiet/widgets"]
            assert page.locator("body").evaluate("(e)=>e.scrollWidth<=innerWidth"), viewport
            fault = "identity"
            page.get_by_role("button", name="Compare popular/widgets").click()
            expect(page.locator("#fork-error")).to_contain_text("Repository identity changed")
            assert len(calls) == 13 and not order()
            page.get_by_label("Sort by").select_option("promising")
            expect(page.locator("#fork-list")).not_to_contain_text("Observed +")
            assert len(calls) == 13
        assert not errors, errors
        assert not external, external
        print(tag, "GET", len(calls), "unexpected", len(external), "errors", len(errors))
    finally:
        if context:
            context.close()
        server.terminate()
        server.wait(timeout=10)


def main():
    if not __debug__:
        raise RuntimeError("Assertions required")
    parser = argparse.ArgumentParser()
    parser.add_argument("--chrome", required=True)
    parser.add_argument("--base", type=Path, required=True)
    parser.add_argument("--screenshot-dir", type=Path)
    args = parser.parse_args()
    if args.screenshot_dir and not args.screenshot_dir.is_dir():
        raise RuntimeError("Use an existing isolated evidence directory")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chrome, headless=True, args=[
            "--disable-background-networking", "--disable-component-update", "--disable-default-apps",
            "--no-first-run", "--disable-sync"])
        try:
            for tag, viewport in [("desktop", {"width": 1280, "height": 900}), ("mobile", {"width": 390, "height": 844})]:
                run(browser, args.base, viewport, tag+"-before", args.screenshot_dir, False)
                run(browser, ROOT, viewport, tag+"-after", args.screenshot_dir, True)
        finally:
            browser.close()


if __name__ == "__main__":
    main()