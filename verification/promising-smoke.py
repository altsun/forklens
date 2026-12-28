"""Native synthetic activity/observed-subject acceptance; no external requests."""
import argparse
from importlib.util import spec_from_file_location, module_from_spec
import json
from pathlib import Path
import subprocess
from urllib.parse import urlsplit, unquote

from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
spec=spec_from_file_location("fixture",Path(__file__).with_name("browser-smoke.py"))
fixtures=module_from_spec(spec)
spec.loader.exec_module(fixtures)
repo,fork=fixtures.repo,fixtures.fork


def main():
    if not __debug__:
        raise RuntimeError("browser verification requires assertions enabled")
    parser=argparse.ArgumentParser()
    parser.add_argument("--chrome",required=True)
    parser.add_argument("--screenshot-dir",type=Path)
    args=parser.parse_args()
    server=subprocess.Popen(["node","scripts/serve.mjs","--port","0"],cwd=ROOT,
                            stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        line=server.stdout.readline().strip()
        assert line.startswith("ForkLens: http://127.0.0.1:")
        local=line.split(" ",1)[1].rstrip("/")
        # Fixed April 1 UTC, January 1 exactly ninety days earlier.
        rows=[
            fork("stale/widgets",3,pushed_at="2025-12-31T23:59:59Z",stargazers_count=99),
            fork("unknown/widgets",4,pushed_at=None,stargazers_count=100),
            fork("archived/widgets",5,pushed_at="2026-04-01T00:00:00Z",stargazers_count=1000,archived=True),
            fork("recent/widgets",2,pushed_at="2026-01-01T00:00:00Z",stargazers_count=0),
            fork("future/widgets",6,pushed_at="2026-04-02T00:00:00Z",stargazers_count=1)
        ]
        calls,external,errors,held=[],[],[],[]
        fault=None
        def respond(route,data,status=200,extra=None):
            headers={"Access-Control-Allow-Origin":local,"Access-Control-Allow-Headers":"accept, x-github-api-version",
                     "Access-Control-Allow-Methods":"GET, OPTIONS","Content-Type":"application/json",
                     "Access-Control-Expose-Headers":"X-RateLimit-Remaining","X-RateLimit-Remaining":"42"}
            headers.update(extra or {})
            route.fulfill(status=status,headers=headers,body=json.dumps(data))
        def dispatch(route):
            req=route.request
            url=urlsplit(req.url)
            origin=url.scheme+"://"+url.netloc
            if origin==local:
                route.continue_()
                return
            if origin!="https://api.github.com":
                external.append(req.url)
                route.abort()
                return
            if req.method=="OPTIONS":
                respond(route,{})
                return
            assert req.method=="GET" and "authorization" not in req.headers and "cookie" not in req.headers
            api=unquote(url.path)
            calls.append(api)
            if api=="/repos/acme/widgets":
                respond(route,repo("acme/widgets"))
            elif api=="/repos/acme/widgets/forks":
                respond(route,rows)
            elif api=="/repos/recent/widgets":
                respond(route,rows[3])
            elif api=="/repos/acme/widgets/compare/acme:main...recent:main":
                if fault=="hold":
                    held.append(route)
                    return
                if fault=="rate":
                    respond(route,{},403,{"X-RateLimit-Remaining":"0"})
                    return
                messages=["Fix parser\nUnsearched body",None,"X"*300+"unsearched suffix"]+["Fixture "+str(n) for n in range(17)]
                respond(route,{"status":"ahead","ahead_by":25,"behind_by":0,"total_commits":25,
                    "commits":[{"sha":format(i,"040x"),"commit":{"message":message}} for i,message in enumerate(messages)]})
            elif api=="/repos/acme/second":
                value=repo("acme/second")
                value.update(id=10,forks_count=0)
                respond(route,value)
            elif api=="/repos/acme/second/forks":
                respond(route,[])
            else:
                external.append(req.url)
                route.abort()
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=args.chrome,headless=True,args=[
                "--disable-background-networking","--disable-component-update","--disable-default-apps",
                "--no-first-run","--disable-sync"])
            context=browser.new_context(viewport={"width":1280,"height":900})
            context.add_init_script("Date.now=()=>Date.UTC(2026,3,1)")
            context.route("**/*",dispatch)
            page=context.new_page()
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(local+"/#repo=acme%2Fwidgets")
            assert not calls
            page.get_by_role("button",name="Explore forks").click()
            expect(page.locator("#loaded-count")).to_have_text("5 loaded")
            assert len(calls)==2
            def order(): return page.locator("#fork-list li a").all_text_contents()
            assert order()==["recent/widgets","stale/widgets","unknown/widgets","future/widgets","archived/widgets"],order()
            expect(page.locator("#ranking-status")).to_contain_text("recent, stale, unknown, archived; then most stars")
            expect(page.locator("#observed-status")).to_contain_text("0 of 5 loaded forks compared")
            expect(page.locator("#fork-list")).to_contain_text("Not compared")
            expect(page.locator("#fork-list")).to_contain_text("Push unknown")
            page.get_by_label("Hide known stale pushes").check()
            page.get_by_label("Hide archived forks").check()
            assert order()==["recent/widgets","unknown/widgets","future/widgets"],order()
            assert len(calls)==2
            page.get_by_label("Hide known stale pushes").uncheck()
            page.get_by_label("Hide archived forks").uncheck()
            page.get_by_label("Search observed commit subjects").fill("fix parser")
            expect(page.locator("#fork-empty")).to_contain_text("Uncompared or unreturned history was not searched")
            assert not order() and len(calls)==2
            page.get_by_label("Search observed commit subjects").fill("")
            page.get_by_role("button",name="Compare recent/widgets").click()
            expect(page.locator("#compare-result")).to_be_visible()
            expect(page.locator("#ahead")).to_have_text("25")
            expect(page.locator("#commits-count")).to_have_text("20 of 25 reported")
            expect(page.locator("#observed-status")).to_contain_text("1 of 5 loaded forks compared · 19 available")
            expect(page.locator("#fork-list")).to_contain_text("Observed +25 / −0")
            assert len(calls)==5
            for needle in ["unsearched body","unsearched suffix","Untitled commit","absent"]:
                page.get_by_label("Search observed commit subjects").fill(needle)
                expect(page.locator("#fork-empty")).to_be_visible()
                assert not order() and len(calls)==5
            page.get_by_label("Search observed commit subjects").fill("FIX PARSER")
            expect(page.locator("#fork-list li")).to_have_count(1)
            assert order()==["recent/widgets"] and len(calls)==5
            if args.screenshot_dir:
                page.screenshot(path=str(args.screenshot_dir/"promising-desktop.png"),full_page=True)
            page.get_by_label("Search observed commit subjects").fill("")
            reset_filters=page.get_by_role("button",name="Reset filters",exact=True)
            metadata=page.locator("#filter")
            subjects=page.locator("#commit-filter")
            sort=page.locator("#sort")
            archived=page.locator("#active-only")
            stale=page.locator("#hide-stale")
            metadata.fill("recent")
            sort.select_option("name")
            archived.check()
            stale.check()
            subjects.fill("FIX PARSER")
            assert order()==["recent/widgets"]
            for scenario in ("combined","empty","defaults"):
                if scenario=="empty":
                    metadata.fill("no-such-owner")
                    expect(page.locator("#fork-empty")).to_be_visible()
                reset_filters.press("Enter")
                expect(reset_filters).to_be_focused()
                expect(metadata).to_have_value("")
                expect(subjects).to_have_value("")
                expect(sort).to_have_value("promising")
                expect(archived).not_to_be_checked()
                expect(stale).not_to_be_checked()
                assert order()==["recent/widgets","stale/widgets","unknown/widgets","future/widgets","archived/widgets"],order()
                expect(page.locator("#compare-result")).to_be_visible()
                expect(page.get_by_role("button",name="Compare recent/widgets")).to_have_attribute("aria-pressed","true")
                expect(page.locator("#ahead")).to_have_text("25")
                expect(page.locator("#observed-status")).to_contain_text("1 of 5 loaded forks compared · 19 available")
                assert len(calls)==5,calls
            fault="rate"
            page.get_by_role("button",name="Compare recent/widgets").click()
            expect(page.locator("#compare-error")).to_contain_text("rate limit")
            expect(page.locator("#observed-status")).to_contain_text("0 of 5 loaded forks compared")
            assert len(calls)==8
            fault="hold"
            page.get_by_role("button",name="Compare recent/widgets").click()
            page.wait_for_timeout(100)
            assert len(held)==1
            page.locator("#repository").fill("acme/second")
            page.get_by_role("button",name="Explore forks").click()
            expect(page.locator("#loaded-count")).to_have_text("0 loaded")
            expect(page.locator("#observed-status")).to_contain_text("0 of 0 loaded forks compared")
            try: respond(held[0],{"status":"identical","ahead_by":0,"behind_by":0,"total_commits":0,"commits":[]})
            except Exception: pass
            expect(page.locator("#observed-status")).to_contain_text("0 of 0 loaded forks compared")
            expect(page.locator("#compare-result")).to_be_hidden()
            page.set_viewport_size({"width":390,"height":844})
            page.locator("#repository").fill("acme/widgets")
            page.get_by_role("button",name="Explore forks").click()
            expect(page.locator("#loaded-count")).to_have_text("5 loaded")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if args.screenshot_dir:
                page.screenshot(path=str(args.screenshot_dir/"promising-mobile.png"),full_page=True)
            assert not external and not errors,(external,errors)
            print(f"PASS Chrome {browser.version}: five loaded ranks, exact recent boundary, stale/archived filters retain unknown, explicit observed 19/20 subjects of 25 ahead, casefold/prefix/placeholder/no hidden GET, retry invalidation and stale replacement, mobile no overflow; {len(calls)} synthetic GET, zero external page requests.")
            context.close()
            browser.close()
    finally:
        server.terminate()
        try: server.wait(timeout=10)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait(timeout=10)


if __name__=="__main__":
    main()
