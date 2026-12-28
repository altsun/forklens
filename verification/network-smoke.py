"""Native browser synthetic metadata network acceptance (no live API)."""
import argparse
from importlib.util import spec_from_file_location, module_from_spec
import json
from pathlib import Path
import subprocess
from urllib.parse import urlsplit, unquote, parse_qs
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
spec=spec_from_file_location("fixture",Path(__file__).with_name("browser-smoke.py"))
fixtures=module_from_spec(spec);spec.loader.exec_module(fixtures)
repo,fork=fixtures.repo,fixtures.fork

def main():
    if not __debug__: raise RuntimeError("verification requires assertions")
    parser=argparse.ArgumentParser();parser.add_argument("--chrome",required=True)
    args=parser.parse_args()
    server=subprocess.Popen(["node","scripts/serve.mjs","--port","0"],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        line=server.stdout.readline().strip()
        assert line.startswith("ForkLens: http://127.0.0.1:")
        local=line.split(" ",1)[1].rstrip("/")
        calls=[];held=[];errors=[];unexpected=[];mode="short"
        def respond(route,data,status=200,rate="42"):
            route.fulfill(status=status,headers={"Access-Control-Allow-Origin":local,
                "Access-Control-Allow-Headers":"accept, x-github-api-version","Access-Control-Allow-Methods":"GET, OPTIONS",
                "Access-Control-Expose-Headers":"X-RateLimit-Remaining","X-RateLimit-Remaining":rate,
                "Content-Type":"application/json"},body=json.dumps(data))
        def dispatch(route):
            request=route.request;url=urlsplit(request.url);origin=url.scheme+"://"+url.netloc
            if origin==local: route.continue_();return
            if origin!="https://api.github.com": unexpected.append(request.url);route.abort();return
            if request.method=="OPTIONS":respond(route,{});return
            assert request.method=="GET" and "authorization" not in request.headers and "cookie" not in request.headers
            path=unquote(url.path);page_no=int(parse_qs(url.query).get("page",["0"])[0])
            calls.append((path,page_no))
            if path=="/repos/acme/widgets":
                r=repo("acme/widgets");r["forks_count"]=46894;respond(route,r)
            elif path=="/repos/acme/second":
                r=repo("acme/second");r.update(id=20000,forks_count=0);respond(route,r)
            elif path=="/repos/acme/second/forks":respond(route,[])
            elif path=="/repos/target/widgets":
                respond(route,fork("target/widgets",9999))
            elif path=="/repos/wrong/widgets":
                # Source root resembles selected repo but direct parent does not.
                respond(route,fork("wrong/widgets",9998,parent={"id":7,"full_name":"other/widgets"},
                    source={"id":1,"full_name":"acme/widgets"}))
            elif path=="/repos/acme/widgets/forks":
                if page_no==2 and mode=="hold":held.append(route);return
                if page_no==2 and mode=="error":respond(route,{},429,"0");return
                if page_no==2 and mode in ("short","rate"):
                    respond(route,[fork("later/widgets",8888)],rate="0" if mode=="rate" else "42");return
                if page_no==3 and mode=="rate":raise AssertionError("known zero rate triggered another GET")
                rows=[fork("owner"+str(page_no)+"-"+str(i)+"/widgets",page_no*100+i+10) for i in range(100)]
                if mode=="pagination":
                    rows=rows[:max(0,total-(page_no-1)*100)]
                respond(route,rows,rate="0" if mode=="zero" and page_no==2 else "42")
            else:unexpected.append(request.url);route.abort()
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=args.chrome,headless=True,args=["--disable-background-networking",
                "--disable-component-update","--disable-default-apps","--no-first-run","--disable-sync"])
            ctx=browser.new_context(viewport={"width":430,"height":900});ctx.route("**/*",dispatch);page=ctx.new_page()
            page.on("pageerror",lambda e:errors.append(str(e)));page.goto(local+"/#repo=acme%2Fwidgets")
            assert not calls
            explore=page.locator("#search");search=page.locator("#network-search");owner=page.locator("#owner-lookup")
            filt=page.locator("#filter");status=page.locator("#network-status");coverage=page.locator("#page-status")
            def reset():
                n=len(calls);page.locator("#repository").fill("acme/widgets");explore.click()
                expect(search).to_be_visible()
                expect(page.locator("#loaded-count")).to_have_text("100 loaded")
                expect(search).to_be_enabled()
                assert calls[n:]==[("/repos/acme/widgets",0),("/repos/acme/widgets/forks",1)],calls[n:]
            reset();n=len(calls);filt.fill("target")
            expect(page.locator("#fork-empty")).to_contain_text("Search more of network")
            assert len(calls)==n
            owner.click();expect(page.get_by_role("link",name="target/widgets",exact=True)).to_be_visible()
            expect(page.locator("#loaded-count")).to_have_text("100 loaded + 1 owner lookup")
            expect(page.locator("#owner-status")).to_contain_text("Verified direct fork")
            assert calls[n:]==[("/repos/target/widgets",0)]
            page.get_by_role("button",name="Reset filters",exact=True).click()
            expect(page.locator("#owner-status")).to_have_text("")
            expect(page.locator("#locator-link")).to_be_hidden()
            expect(page.locator("#loaded-count")).to_have_text("100 loaded + 1 owner lookup")
            expect(page.get_by_role("link",name="target/widgets",exact=True)).to_be_visible()
            assert len(calls)==n+1,calls[n:]
            filt.fill("wrong");expect(page.locator("#owner-status")).to_have_text("")
            owner.click();expect(page.locator("#owner-status")).to_contain_text("not a verified direct fork")
            expect(owner).to_be_enabled();expect(page.get_by_role("link",name="wrong/widgets",exact=True)).to_have_count(0)
            filt.fill("bad owner");n=len(calls);owner.click();expect(page.locator("#owner-status")).to_contain_text("exact GitHub username")
            assert len(calls)==n
            filt.fill("later");n=len(calls);search.click()
            expect(page.get_by_role("link",name="later/widgets",exact=True)).to_be_visible()
            expect(status).to_contain_text("API pages exhausted")
            expect(coverage).to_contain_text("prevent a complete census")
            assert calls[n:]==[("/repos/acme/widgets/forks",2)],calls[n:]
            # Last pages with one result and with a full 200 results.
            mode="pagination"
            for total in (201,400):
                reset();filt.fill("owner");search.click()
                expect(page.locator("#loaded-count")).to_have_text(f"{total} loaded")
                expect(page.locator("#network-stop")).to_be_hidden()
                n=len(calls)
                for action,destination,bounds,count in (
                    ("next","prev",f"201–{total}",total-200),
                    ("prev","next","1–200",200),
                ):
                    button=page.locator("#result-"+action)
                    button.focus();button.press("Enter")
                    expect(page.locator("#result-status")).to_have_text(
                        f"Results {bounds} of {total} matches (all retained metadata searched).")
                    expect(page.locator("#fork-list > li")).to_have_count(count)
                    expect(button).to_be_hidden()
                    target=page.locator("#result-"+destination)
                    expect(target).to_be_visible()
                    expect(target).to_be_focused()
                    assert target.evaluate("""el => el.matches(':focus-visible') &&
                        getComputedStyle(el).outlineStyle !== 'none' && parseFloat(getComputedStyle(el).outlineWidth)>0""")
                    expect(filt).to_have_value("owner")
                    expect(page.locator("#compare-again")).to_be_disabled()
                    expect(page.locator('#fork-list [aria-pressed="true"]')).to_have_count(0)
                    assert len(calls)==n,calls[n:]
                page.locator("#result-next").click()
                page.get_by_role("button",name="Reset filters",exact=True).press("Space")
                expect(page.locator("#result-status")).to_have_text(
                    f"Results 1–200 of {total} matches (all retained metadata searched).")
                expect(filt).to_have_value("")
                assert len(calls)==n,calls[n:]
            # On a middle page, keep the activated button focused. At either
            # boundary a programmatic click (not a pointer click) must not
            # steal focus from the filter.
            total=401
            reset();filt.fill("owner");search.click()
            expect(page.locator("#loaded-count")).to_have_text("401 loaded")
            expect(page.locator("#network-stop")).to_be_hidden()
            n=len(calls)
            for action,bounds,count,boundary in (
                ("next","201–400",200,False),
                ("next","401–401",1,True),
                ("prev","201–400",200,False),
                ("prev","1–200",200,True),
            ):
                button=page.locator("#result-"+action)
                expect(button).to_be_visible()
                if boundary:
                    filt.focus();expect(filt).to_be_focused()
                    button.evaluate("el => el.click()")
                else:
                    button.focus();button.press("Enter")
                expect(page.locator("#result-status")).to_have_text(
                    f"Results {bounds} of 401 matches (all retained metadata searched).")
                expect(page.locator("#fork-list > li")).to_have_count(count)
                if boundary:
                    expect(button).to_be_hidden()
                    expect(filt).to_be_focused()
                else:
                    expect(button).to_be_visible()
                    expect(button).to_be_focused()
                expect(filt).to_have_value("owner")
                expect(page.locator("#compare-again")).to_be_disabled()
                expect(page.locator('#fork-list [aria-pressed="true"]')).to_have_count(0)
                assert len(calls)==n,calls[n:]
            mode="long";reset();filt.fill("needle");n=len(calls);search.click()
            expect(status).to_contain_text("Batch complete",timeout=15000)
            expect(search).to_be_enabled()
            assert calls[n:]==[("/repos/acme/widgets/forks",i) for i in range(2,12)]
            expect(page.locator("#loaded-count")).to_have_text("1,100 loaded")
            n=len(calls);filt.fill("")
            expect(page.locator("#fork-list > li")).to_have_count(200)
            expect(page.locator("#result-status")).to_contain_text("1–200 of 1,100")
            page.locator("#result-next").click()
            expect(page.locator("#result-status")).to_contain_text("201–400 of 1,100")
            expect(page.locator("#fork-list > li")).to_have_count(200)
            assert len(calls)==n
            filt.fill("owner11-99")
            expect(page.get_by_role("link",name="owner11-99/widgets",exact=True)).to_be_visible()
            assert len(calls)==n
            mode="zero";reset();n=len(calls);search.click();expect(status).to_contain_text("rate budget exhausted")
            assert calls[n:]==[("/repos/acme/widgets/forks",2)],calls[n:];expect(search).to_be_enabled()
            mode="error";reset();n=len(calls);search.click();expect(status).to_contain_text("stopped on an error")
            expect(page.locator("#fork-error")).to_contain_text("rate limit")
            assert calls[n:]==[("/repos/acme/widgets/forks",2)],calls[n:];expect(search).to_be_enabled()
            mode="hold";reset();n=len(calls);search.click()
            expect(status).to_contain_text("stopped on an error",timeout=20000)
            expect(page.locator("#fork-error")).to_contain_text("timed out")
            expect(search).to_be_enabled()
            assert calls[n:]==[("/repos/acme/widgets/forks",2)],calls[n:]
            stop=page.locator("#network-stop")
            for keyboard in (True,False):
                reset();n=len(calls)
                with page.expect_request(lambda r: r.method=="GET" and urlsplit(r.url).path=="/repos/acme/widgets/forks"):
                    search.click()
                expect(stop).to_be_visible()
                stop.focus();expect(stop).to_be_focused()
                if keyboard:
                    stop.press("Enter")
                else:
                    # Programmatic stop after the user has moved focus elsewhere.
                    filt.focus();expect(filt).to_be_focused()
                    stop.evaluate("el => el.click()")
                expect(status).to_have_text("Search stopped. Loaded results kept; continue explicitly.")
                expect(stop).to_be_hidden()
                expect(search).to_be_enabled()
                expect(page.locator("#loaded-count")).to_have_text("100 loaded")
                expect(coverage).to_contain_text("Page 1 complete; next page 2")
                target=status if keyboard else filt
                expect(target).to_be_visible()
                expect(target).to_be_enabled()
                expect(target).to_be_focused()
                if keyboard:
                    expect(status).to_be_in_viewport()
                    assert status.evaluate("el => el.matches(':focus-visible')")
                assert calls[n:]==[("/repos/acme/widgets/forks",2)],calls[n:]
            mode="short";search.click();expect(status).to_contain_text("API pages exhausted")
            expect(page.locator("#loaded-count")).to_have_text("101 loaded")
            assert calls[n:]==[("/repos/acme/widgets/forks",2)]*2,calls[n:]
            held_before=len(held)
            mode="hold";reset();search.click()
            for _ in range(50):
                if len(held)>held_before:break
                page.wait_for_timeout(50)
            assert len(held)>held_before
            page.locator("#repository").fill("acme/second");explore.click()
            expect(page.locator("#repo-link")).to_have_text("acme/second")
            expect(page.locator("#loaded-count")).to_have_text("0 loaded")
            expect(page.locator("#network-stop")).to_be_hidden()
            expect(status).to_have_text("")
            assert not unexpected and not errors,(unexpected,errors)
            browser.close()
        print(json.dumps({"passed":True,"synthetic_gets":len(calls),"owner_lookup":1,"batch_pages":10,
            "partial_count":True,"rate_zero":True,"rate_error":True,"deadline":True,"stop_resume":True,"stale_reset":True,
            "unexpected":len(unexpected),"page_errors":len(errors)}))
    finally:
        server.terminate();server.wait(timeout=10)

if __name__=="__main__":main()
