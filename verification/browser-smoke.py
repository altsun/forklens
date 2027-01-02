"""Native browser smoke with synthetic GitHub responses; never contacts GitHub."""
import argparse
import json
import os
import subprocess
from pathlib import Path
from urllib.parse import urlsplit, unquote, parse_qs

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


def repo(full_name, **extra):
    owner, name = full_name.split("/")
    return dict(id=1, full_name=full_name, name=name, owner={"login": owner},
                private=False, visibility="public", fork=False, archived=False,
                default_branch="main", description="Synthetic fixture",
                language="JavaScript", stargazers_count=1, forks_count=100,
                pushed_at="2026-01-01T12:00:00Z", updated_at="2026-01-02T12:00:00Z",
                **extra)


def fork(full_name, ident, **extra):
    value = repo(full_name)
    value.update(id=ident, fork=True, parent={"id": 1, "full_name": "acme/widgets"})
    value.update(extra)
    return value


def assert_skip_link_visibility(page, visible):
    box = page.locator(".skip-link").bounding_box()
    assert box is not None, "Skip link must have a bounding box"
    width, height = page.evaluate("() => [window.innerWidth, window.innerHeight]")
    inside = (box["x"] >= 0 and box["y"] >= 0 and
              box["x"] + box["width"] <= width and
              box["y"] + box["height"] <= height)
    assert inside is visible, ("Unexpected skip-link viewport bounds", box, width, height)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--chrome", required=True, help="Existing Chrome executable; no browser download")
    parser.add_argument("--screenshot-dir", type=Path, help="Optional existing private output directory")
    args = parser.parse_args()
    server = subprocess.Popen(["node", "scripts/serve.mjs", "--port", "0"], cwd=ROOT,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
                              creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    try:
        line = server.stdout.readline().strip()
        assert line.startswith("ForkLens: http://127.0.0.1:"), line
        local = line.split(" ", 1)[1].rstrip("/")
        calls, held, held_compare, unexpected = [], [], [], []
        upstream_calls = 0
        page2_calls = 0
        hold_compare = False
        parent_fault = None
        comparison_fault = None
        first = fork("forker/widgets", 2, description="<img src=x onerror=alert(1)>",
                     stargazers_count=1000, default_branch="old-default")
        page1 = [first] + [fork("fixture" + str(i) + "/widgets", i + 3,
                                 stargazers_count=i, parent=None) for i in range(99)]
        # Fork-list response need not include parent metadata. Individual
        # repository request below must prove it before comparison.
        for value in page1[1:]:
            value.pop("parent", None)

        def response(route, data, status=200, extra=None):
            headers = {"Access-Control-Allow-Origin": local,
                       "Access-Control-Allow-Headers": "accept, x-github-api-version",
                       "Access-Control-Allow-Methods": "GET, OPTIONS",
                       "Access-Control-Expose-Headers": "Link, X-RateLimit-Remaining, X-RateLimit-Reset",
                       "X-RateLimit-Remaining": "42", "Content-Type": "application/json"}
            headers.update(extra or {})
            route.fulfill(status=status, headers=headers, body=json.dumps(data))

        def dispatch(route):
            nonlocal upstream_calls, page2_calls
            req = route.request
            url = urlsplit(req.url)
            origin = url.scheme + "://" + url.netloc
            if origin == local:
                route.continue_()
                return
            if origin != "https://api.github.com":
                unexpected.append(origin)
                route.abort()
                return
            if req.method == "OPTIONS":
                response(route, {}, 200)
                return
            assert req.method == "GET", req.method
            assert "authorization" not in req.headers and "cookie" not in req.headers
            assert req.headers.get("x-github-api-version") == "2026-03-10"
            path = unquote(url.path)
            params = parse_qs(url.query)
            calls.append((path, params))
            if path == "/repos/acme/slow":
                held.append(route)
            elif path == "/repos/acme/second":
                value = repo("acme/second")
                value.update(id=200, forks_count=0)
                response(route, value)
            elif path == "/repos/acme/second/forks":
                response(route, [])
            elif path == "/repos/acme/widgets":
                upstream_calls += 1
                value = repo("acme/widgets")
                value["default_branch"] = "main" if upstream_calls == 1 else "release/2026"
                response(route, value)
            elif path == "/repos/acme/widgets/forks":
                assert params.get("per_page") == ["100"]
                if params["page"] == ["1"]:
                    response(route, page1, extra={"Link": '<https://invalid.example/page>; rel="next"'})
                elif params["page"] == ["2"]:
                    page2_calls += 1
                    if page2_calls == 1:
                        response(route, {"message":"rate limit fixture"}, 403,
                                 {"X-RateLimit-Remaining":"0","X-RateLimit-Reset":"1"})
                    else:
                        response(route, [first, fork("newfork/widgets", 103)])
                else:
                    raise AssertionError("Unexpected page")
            elif path == "/repos/forker/widgets":
                value = fork("forker/widgets", 2, default_branch="topic/v2")
                if parent_fault == "missing":
                    value["parent"] = {"full_name": "acme/widgets"}
                elif parent_fault == "wrong":
                    value["parent"] = {"id": 99, "full_name": "acme/widgets"}
                response(route, value)
            elif path == "/repos/newfork/widgets":
                response(route, fork("newfork/widgets", 103, default_branch="stable"))
            elif path == "/repos/acme/widgets/compare/acme:release/2026...newfork:stable":
                response(route, {"status":"behind","ahead_by":0,"behind_by":2,"total_commits":0,"commits":[]})
            elif path == "/repos/acme/widgets/compare/acme:release/2026...forker:topic/v2":
                if hold_compare:
                    held_compare.append(route)
                    return
                assert params["per_page"] == ["20"] and params["page"] == ["1"]
                if comparison_fault == "contradictory":
                    response(route, {"status":"identical","ahead_by":0,"behind_by":0,"total_commits":1,
                                     "commits":[{"sha":"a"*40,"commit":{"message":"Contradiction"}}]})
                    return
                if comparison_fault == "cap":
                    response(route, {"status":"ahead","ahead_by":25,"behind_by":0,"total_commits":25,
                                     "commits":[{"sha":format(i,"040x"),"commit":{"message":"Fixture "+str(i)}}
                                                for i in range(20)]})
                    return
                response(route, {"status":"diverged","ahead_by":3,"behind_by":2,"total_commits":3,
                                 "commits":[{"sha":"a"*40,"commit":{"message":"<svg onload=alert(1)>",
                                     "author":{"date":"2026-01-03T00:00:00Z"}},"author":{"login":"fixture"}}]})
            else:
                unexpected.append(path)
                route.abort()

        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=args.chrome, headless=True,
                                        args=["--disable-background-networking", "--disable-component-update",
                                              "--disable-default-apps", "--no-first-run", "--disable-sync"])
            context = browser.new_context(viewport={"width":1280,"height":900}, device_scale_factor=1)
            context.route("**/*", dispatch)
            page = context.new_page()
            page_errors = []
            page.on("pageerror", lambda error: page_errors.append(str(error)))
            page.goto(local + "/")
            expect(page.get_by_role("heading", name="Find the forks worth exploring.")).to_be_visible()
            expect(page.locator("#workspace")).to_be_hidden()
            skip_link = page.locator(".skip-link")
            expect(skip_link).not_to_be_focused()
            assert_skip_link_visibility(page, False)
            skip_link.evaluate("(link) => link.setAttribute('href', '#missing')")
            page.keyboard.press("Tab")
            expect(skip_link).to_be_focused()
            assert_skip_link_visibility(page, True)
            page.keyboard.press("Enter")
            expect(page.locator("#main")).not_to_be_focused()
            skip_link.evaluate("(link) => link.setAttribute('href', '#main')")
            page.keyboard.press("Enter")
            expect(page.locator("#main")).to_be_focused()
            expect(page.locator("#share-status")).to_be_empty()
            page.keyboard.press("Tab")
            expect(page.locator("#repository")).to_be_focused()
            calls_before_mobile_skip = len(calls)
            mobile_skip_page = context.new_page()
            mobile_skip_page.set_viewport_size({"width":390,"height":844})
            mobile_skip_page.goto(local + "/")
            mobile_skip_link = mobile_skip_page.locator(".skip-link")
            expect(mobile_skip_link).not_to_be_focused()
            assert_skip_link_visibility(mobile_skip_page, False)
            mobile_skip_page.keyboard.press("Tab")
            expect(mobile_skip_link).to_be_focused()
            assert_skip_link_visibility(mobile_skip_page, True)
            expect(mobile_skip_link).to_be_visible()
            mobile_skip_page.keyboard.press("Enter")
            expect(mobile_skip_page.locator("#main")).to_be_focused()
            mobile_skip_page.keyboard.press("Tab")
            expect(mobile_skip_page.locator("#repository")).to_be_focused()
            assert mobile_skip_page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            assert len(calls) == calls_before_mobile_skip
            mobile_skip_page.close()
            share_page = context.new_page()
            share_page.goto(local + "/#repo=acme%2Fwidgets")
            expect(share_page.locator("#repository")).to_have_value("acme/widgets")
            expect(share_page.locator("#share-status")).to_contain_text("Repository prefilled from a share link")
            assert len(calls) == calls_before_mobile_skip
            share_page.close()
            page.locator("#repository").fill("https://invalid.example/acme/widgets")
            page.locator("#search").click()
            expect(page.locator("#search-error")).to_be_visible()
            assert not calls
            page.locator("#example").click()
            expect(page.locator("#repository")).to_have_value("octocat/Hello-World")
            assert not calls
            page.locator("#repository").fill("acme/widgets")
            page.locator("#search").click()
            expect(page.locator("#loaded-count")).to_have_text("100 loaded")
            expect(page.locator("#upstream-branch")).to_have_text("main")
            page.locator("#filter").fill("forker/widgets")
            expect(page.locator("#fork-list li")).to_have_count(1)
            expect(page.locator("#fork-list")).to_contain_text("<img src=x onerror=alert(1)>")
            expect(page.locator("#fork-list img")).to_have_count(0)
            page.get_by_role("button", name="Compare forker/widgets").click()
            expect(page.locator("#compare-result")).to_be_visible()
            expect(page.locator("#base-branch")).to_have_text("release/2026")
            expect(page.locator("#upstream-branch")).to_have_text("release/2026")
            expect(page.locator("#head-branch")).to_have_text("topic/v2")
            expect(page.locator("#ahead")).to_have_text("3")
            expect(page.locator("#behind")).to_have_text("2")
            expect(page.locator("#commit-list")).to_contain_text("<svg onload=alert(1)>")
            expect(page.locator("#commit-list svg")).to_have_count(0)
            expect(page.locator("#compare-link")).to_have_attribute(
                "href","https://github.com/acme/widgets/compare/acme%3Arelease%2F2026...forker%3Atopic%2Fv2")
            rows_before_main_skip = page.locator("#fork-list").inner_text()
            selection_before_main_skip = page.locator("#head-name").inner_text()
            calls_before_main_skip = len(calls)
            page.evaluate("window.location.hash = '#compare-result'")
            assert page.evaluate("window.location.hash") == "#compare-result"
            skip_link.focus()
            page.keyboard.press("Enter")
            expect(page.locator("#main")).to_be_focused()
            assert page.evaluate("window.location.hash") == "#main"
            assert page.locator("#fork-list").inner_text() == rows_before_main_skip
            expect(page.locator("#head-name")).to_have_text(selection_before_main_skip)
            expect(page.locator("#compare-result")).to_be_visible()
            assert len(calls) == calls_before_main_skip
            # Supplied parent name alone is not a proof of stable identity.
            # Both negative cases must stop before any comparison GET.
            compare_before = sum("/compare/" in path for path, _ in calls)
            parent_fault = "missing"
            page.get_by_role("button", name="Compare forker/widgets").click()
            expect(page.locator("#compare-error")).to_contain_text("no longer verified as a direct fork")
            expect(page.locator("#compare-result")).to_be_hidden()
            assert sum("/compare/" in path for path, _ in calls) == compare_before
            parent_fault = "wrong"
            page.get_by_role("button", name="Compare forker/widgets").click()
            expect(page.locator("#network-status")).to_contain_text("identity changed")
            expect(page.locator("#compare-result")).to_be_hidden()
            expect(page.get_by_role("button",name="Compare forker/widgets")).to_be_disabled()
            assert sum("/compare/" in path for path, _ in calls) == compare_before
            parent_fault = None
            page.locator("#search").click()
            expect(page.locator("#loaded-count")).to_have_text("100 loaded")
            expect(page.get_by_role("button",name="Compare forker/widgets")).to_be_enabled()
            comparison_fault = "contradictory"
            page.get_by_role("button", name="Compare forker/widgets").click()
            expect(page.locator("#compare-error")).to_contain_text("inconsistent comparison counts")
            expect(page.locator("#compare-result")).to_be_hidden()
            comparison_fault = "cap"
            page.get_by_role("button", name="Compare forker/widgets").click()
            expect(page.locator("#compare-result")).to_be_visible()
            expect(page.locator("#ahead")).to_have_text("25")
            expect(page.locator("#commits-count")).to_have_text("20 of 25 reported")
            expect(page.locator("#commit-list li")).to_have_count(20)
            expect(page.locator("#compare-result")).to_contain_text("Up to 20 commits")
            comparison_fault = None
            page.get_by_role("button", name="Compare forker/widgets").click()
            expect(page.locator("#compare-result")).to_be_visible()
            expect(page.locator("#compare-state")).to_have_text("Branches have diverged")
            page.locator("#load-more").click()
            expect(page.locator("#fork-error")).to_contain_text("rate limit")
            expect(page.locator("#loaded-count")).to_have_text("100 loaded")
            page.locator("#load-more").click()
            expect(page.locator("#loaded-count")).to_have_text("101 loaded")
            expect(page.locator("#fork-status")).to_contain_text("duplicate")
            expect(page.locator("#load-more")).to_be_hidden()
            if args.screenshot_dir:
                page.screenshot(path=str(args.screenshot_dir/"forklens-desktop.png"),full_page=True)
            # Delayed compare must never replace a newly selected fork.
            hold_compare = True
            page.get_by_role("button", name="Compare forker/widgets").click()
            page.wait_for_timeout(100)
            assert len(held_compare) == 1
            page.locator("#filter").fill("newfork/widgets")
            page.get_by_role("button", name="Compare newfork/widgets").click()
            expect(page.locator("#head-name")).to_have_text("newfork/widgets")
            expect(page.locator("#compare-state")).to_have_text("Fork is behind upstream")
            try:
                response(held_compare[0], {"status":"identical","ahead_by":0,"behind_by":0,"total_commits":0,"commits":[]})
            except Exception:
                pass
            expect(page.locator("#head-name")).to_have_text("newfork/widgets")
            hold_compare = False
            # A delayed search response must not overwrite the replacement.
            page.locator("#repository").fill("acme/slow")
            page.locator("#search").click()
            expect(page.locator("#search-status")).to_contain_text("Checking")
            page.wait_for_timeout(100)
            assert len(held)==1
            page.locator("#repository").fill("acme/second")
            page.locator("#search").click()
            expect(page.locator("#repo-link")).to_have_text("acme/second")
            expect(page.locator("#loaded-count")).to_have_text("0 loaded")
            try:
                value=repo("acme/slow")
                value["id"]=201
                response(held[0],value)
            except Exception:
                pass  # browser may already have canceled the obsolete fetch
            expect(page.locator("#repo-link")).to_have_text("acme/second")
            page.set_viewport_size({"width":390,"height":844})
            page.locator("#repository").fill("acme/widgets")
            page.locator("#search").click()
            expect(page.locator("#loaded-count")).to_have_text("100 loaded")
            page.locator("#filter").fill("forker/widgets")
            page.get_by_role("button", name="Compare forker/widgets").focus()
            page.get_by_role("button", name="Compare forker/widgets").press("Enter")
            expect(page.locator("#compare-result")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            if args.screenshot_dir:
                page.screenshot(path=str(args.screenshot_dir/"forklens-mobile.png"),full_page=True)
            assert not unexpected, unexpected
            assert not page_errors, page_errors
            assert sum(path=="/repos/acme/widgets/forks" and params.get("page")==["2"] for path,params in calls)==2
            print("PASS: native Chrome",browser.version,
                  "| invalid input/no-request, 100 to 101 bounded paging+rate-limit retry, fresh-ref comparison,",
                  "literal hostile text, exact original links, missing/wrong parent ID, contradictory counts, 20 of 25 cap, stale-search and stale-compare cancellation, mobile keyboard/no overflow;",
                  str(len(calls))+" synthetic GET requests, zero external requests.")
            context.close()
            browser.close()
    finally:
        server.terminate()
        try:
            server.wait(timeout=10)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait(timeout=10)


if __name__ == "__main__":
    main()
