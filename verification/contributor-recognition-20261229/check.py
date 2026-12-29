"""L1 contributor recognition: exact reversible README-only insertion and merge receipts."""
import json
import re
import subprocess
import sys
from pathlib import Path

CFG = {'repo': 'forklens', 'base': '6760e880f3406b6d8eaa15cfd877a452a5e29901', 'user': 'hdphuc201', 'prs': [[30, '90a395a37c693b3461b6b18c03daf39dacf86657'], [31, 'b555bad79e84132b5abd65c95376180a906a3d74'], [33, 'd173933e78e971748713011a0e55d41b94de274b'], [34, 'fff6d2f523fc1abc11ba4d690b9a5c6733629358']], 'files': {'README.md': {'anchor': '\nReleased under the [MIT License](LICENSE).', 'insert': '- [@hdphuc201](https://github.com/hdphuc201) - keyboard focus at pagination and search boundaries ([#30](https://github.com/altsun/forklens/pull/30), [#31](https://github.com/altsun/forklens/pull/31)), fork ordering tests ([#33](https://github.com/altsun/forklens/pull/33)), and local filter reset ([#34](https://github.com/altsun/forklens/pull/34)).\n'}}, 'ci': 'Existing Tests runs on PR and main push; ScanCode caller is main-push/dispatch only. Pages is manual exact-source dispatch, not requested.'}
ROOT = Path(__file__).resolve().parents[2]
PROOF = "verification/contributor-recognition-20261229"
EXPECTED = set(CFG["files"]) | {PROOF+"/README.md", PROOF+"/check.py"}

def require(ok, label):
    if not ok:
        raise SystemExit(label)

def git(*args):
    return subprocess.check_output(["git","-C",str(ROOT),*args])

def old(path):
    return git("show",CFG["base"]+":"+path)

def new(path, rev):
    return git("show",rev+":"+path)

def expected(path, previous):
    data=CFG["files"][path]
    anchor=data["anchor"].encode()
    addition=data["insert"].encode()
    if not anchor:
        return previous+addition
    require(previous.count(anchor)==1,"insertion anchor not unique")
    return previous.replace(anchor,addition+anchor,1)

def verify(paths, previous, changed):
    if paths!=EXPECTED:
        return "paths"
    for path in CFG["files"]:
        before=previous[path]
        after=changed[path]
        user=("@"+CFG["user"]).encode()
        profile=("https://github.com/"+CFG["user"]).encode()
        if before.count(user)!=0 or after.count(user)!=1 or after.count(profile)!=1:
            return "identity"
        prefix="https://github.com/altsun/"+CFG["repo"]+"/pull/"
        # Exact inserted line, independently check its links against literal GitHub metadata.
        entry=next((line for line in after.splitlines() if user in line),b"")
        found=re.findall(re.escape(prefix.encode())+rb"(\d+)\)",entry)
        if [int(n) for n in found]!=[n for n,_ in CFG["prs"]]:
            return "pr-identity"
        if after!=expected(path,before):
            return "preservation"
    return "PASS"

def main():
    require(__debug__,"Contributor recognition checker requires assertions enabled")
    staged=len(sys.argv)==2 and sys.argv[1]=="--staged"
    require(len(sys.argv)<=2,"expected --staged or exact commit")
    rev="" if staged else (sys.argv[1] if len(sys.argv)==2 else "HEAD")
    require(git("rev-parse","HEAD" if staged else rev+"^").decode().strip()==CFG["base"],"base mismatch")
    args=["diff"]+(["--cached"] if staged else [])+["--name-only","-z",CFG["base"]]+([] if staged else [rev])
    paths=set(filter(None,git(*args).decode().split("\0")))
    previous={p:old(p) for p in CFG["files"]}
    changed={p:new(p,rev) for p in CFG["files"]}
    require(verify(paths,previous,changed)=="PASS","exact candidate mismatch")
    for number,merge in CFG["prs"]:
        require(subprocess.call(["git","-C",str(ROOT),"merge-base","--is-ancestor",merge,CFG["base"]])==0,"merged receipt is not ancestral")
    first=next(iter(CFG["files"]))
    line=next(line for line in changed[first].splitlines() if ("@"+CFG["user"]).encode() in line)
    controls=[
      ("extra-path",paths|{"unrelated"},changed,"paths"),
      ("missing-path",paths-{first},changed,"paths"),
      ("duplicate",paths,dict(changed,**{first:changed[first]+b"\n"+line}),"identity"),
      ("wrong-contributor",paths,dict(changed,**{first:changed[first].replace(("@"+CFG["user"]).encode(),b"@other")}),"identity"),
      ("wrong-pr",paths,dict(changed,**{first:changed[first].replace(("/pull/"+str(CFG["prs"][0][0])+")").encode(),b"/pull/999999)\x00")}),"pr-identity"),
      ("unrelated-edit",paths,dict(changed,**{first:changed[first]+b"\nunrelated text"}),"preservation"),
    ]
    for label,p,data,want in controls:
        require(verify(p,previous,data)==want,"control: "+label)
    print(json.dumps({"status":"PASS","base":CFG["base"],"repo":CFG["repo"],"prs":CFG["prs"],"readmes":list(CFG["files"]),"positive":1,"negative":len(controls),"controls":[x[0] for x in controls],"limits":"literal remote metadata receipt, local ancestry, exact byte comparison; no live link/image execution"},sort_keys=True))
if __name__=="__main__":
    main()
