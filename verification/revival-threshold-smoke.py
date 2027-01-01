"""Synthetic browser acceptance for the configurable inactivity filter."""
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
        # Fictional names/IDs; the push ages and distinct default branches
        # mirror the motivating public metadata pattern, not actual requests.
        u = fixtures.repo("acme/widgets")
        u.update(archived=False, forks_count=3, pushed_at="2026-10-22T13:18:56Z")
        rows = [
            fixtures.fork("popular/widgets", 2, pushed_at="2027-01-01T06:00:00Z", stargazers_count=900),
            fixtures.fork("quiet/widgets", 3, pushed_at="2027-01-01T02:33:05Z",
                          stargazers_count=0, default_branch="fork-main"),
            fixtures.fork("old/widgets", 4, pushed_at="2026-06-01T00:00:00Z", stargazers_count=999),
        ]
        calls, errors, external = [], [], []

        def respond(route, payload, status=200):
            headers = {"Access-Control-Allow-Origin": local, "Access-Control-Allow-Headers": "accept,x-github-api-version",
                       "Access-Control-Allow-Methods": "GET,OPTIONS", "Access-Control-Expose-Headers": "X-RateLimit-Remaining",
                       "Content-Type": "application/json", "X-RateLimit-Remaining": "42"}
            route.fulfill(status=status, headers=headers, body=json.dumps(payload))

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
            elif path == "/repos/quiet/widgets":
                respond(route, rows[1])
            elif path == "/repos/acme/widgets/compare/acme:main...quiet:fork-main":
                respond(route, {"status": "diverged", "ahead_by": 25, "behind_by": 1, "total_commits": 25,
                                "commits": [{"sha": format(n+1,"040x"), "commit": {"message": "Synthetic change",
                                     "author": {"date": "2026-12-30T00:00:00Z" if n == 0 else None}}} for n in range(20)]})
            else:
                external.append(request.url)
                route.abort()

        context = browser.new_context(viewport=viewport)
        context.add_init_script("Date.now=()=>Date.UTC(2027,0,1,9)")
        context.route("**/*", dispatch)
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(local + "/#repo=acme%2Fwidgets")
        assert not calls
        page.get_by_role("button", name="Explore forks").click()
        expect(page.locator("#loaded-count")).to_have_text("3 loaded")
        assert len(calls) == 2
        sort = page.get_by_label("Sort by")
        assert sort.input_value() == "promising"
        threshold = page.locator("#revival-threshold")
        if changed:
            expect(threshold).to_be_hidden()
            expect(threshold).to_be_disabled()
        sort.select_option("revival")

        def order():
            return page.locator("#fork-list li a").all_text_contents()
        if changed:
            expect(threshold).to_be_visible()
            expect(threshold).to_be_enabled()
            assert threshold.input_value() == "30"
            assert order()==["popular/widgets","quiet/widgets"]
            expect(page.locator("#ranking-status")).to_contain_text("over 30 days")
            expect(page.locator("#ranking-status")).to_contain_text("within 90 days")
        else:
            assert not order()
            expect(page.locator("#fork-empty")).to_contain_text("180 days")
        assert len(calls)==2
        if screenshots:
            sort.scroll_into_view_if_needed()
            page.screenshot(path=screenshots / f"{tag}-shortlist.png", full_page=True)
        if changed:
            threshold.select_option("60")
            assert order()==["popular/widgets","quiet/widgets"]
            threshold.select_option("90")
            assert not order()
            expect(page.locator("#fork-empty")).to_contain_text("90 days")
            threshold.select_option("180")
            assert not order()
            threshold.select_option("365")
            assert not order()
            threshold.select_option("90")
            assert len(calls)==2
        # A compare under a nonqualifying threshold must stay available when
        # lowering the threshold later. Promising mode remains unchanged.
        sort.select_option("promising")
        if changed:
            expect(threshold).to_be_hidden()
            expect(threshold).to_be_disabled()
        page.get_by_role("button", name="Compare quiet/widgets").click()
        expect(page.locator("#compare-result")).to_be_visible()
        expect(page.locator("#ahead")).to_have_text("25")
        expect(page.locator("#head-branch")).to_have_text("fork-main")
        assert len(calls)==5
        sort.select_option("revival")
        if changed:
            assert threshold.input_value()=="90"
            assert not order()
            threshold.focus()
            threshold.press("Home")
            expect(threshold).to_have_value("30")
            expect(threshold).to_be_focused()
            assert order()==["quiet/widgets","popular/widgets"], order()
            expect(page.locator("#fork-list")).to_contain_text("Recent unique commit observed")
            expect(page.locator("#fork-list")).to_contain_text("partial/unknown dates")
            assert len(calls)==5
        else:
            assert not order()
        if screenshots:
            sort.scroll_into_view_if_needed()
            page.screenshot(path=screenshots / f"{tag}-compared.png", full_page=True)
        if changed:
            for value in ("90","30","365","60","30"):
                threshold.select_option(value)
                assert order()==([] if value in ("90","365") else ["quiet/widgets","popular/widgets"])
                assert len(calls)==5
            # Invalid DOM selection fails closed; no heuristic widening.
            threshold.evaluate("""e=>{e.add(new Option('invalid','030'));e.value='030';
                  e.dispatchEvent(new Event('change',{bubbles:true}));}""")
            assert not order()
            expect(page.locator("#fork-empty")).to_contain_text("supported upstream inactivity")
            threshold.select_option("30")
            assert order()==["quiet/widgets","popular/widgets"]
            assert len(calls)==5
            assert page.locator("body").evaluate("(e)=>e.scrollWidth<=innerWidth"), viewport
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
    parser.add_argument("--base", required=True, type=Path)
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