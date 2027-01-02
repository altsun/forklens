"""Offline source integrity and synthetic bridge resolver proof; no real GitHub IO."""
from __future__ import annotations

import hashlib
import itertools
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

import yaml

ROOT=Path(__file__).resolve().parents[2]
PIN="85c9561369e841708362ba57c0680a4589c43b77"
PROFILE_BLOB="7930b35c8d971cab6a97d71f835e3b27b8fdb1f8"
CHECKER_BLOB="79fe6bb5c3fd2be5ff3bfa95f4175e23c94587dc"
CI_SHA="d850840e358972a5b61aee35f74ba1217589fa4f06b38d71901d6759d84fc01d"
BRIDGE=ROOT/".github/workflows/merge-gate-trigger.yml"
PROFILE=ROOT/".github/merge-gate/profile.v1.json"
CANON=ROOT/".github/merge-gate/canonical-profile.v1.json"
CHECKER=ROOT/".github/merge-gate/check.py"
SHA="a"*40
EXPECTED_IF=(
    "${{ github.repository == 'altsun/forklens' && github.repository_id == 1513733717 && "
    "((github.event_name == 'workflow_run' && github.event.workflow_run.event == 'pull_request' "
    "&& github.event.workflow_run.workflow_id == 470313304) || (github.event_name == "
    "'issue_comment' && github.event.issue.pull_request != null && "
    "(github.event.comment.author_association == 'OWNER' || "
    "github.event.comment.author_association == 'MEMBER' || "
    "github.event.comment.author_association == 'COLLABORATOR'))) }}"
)


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


class StrictLoader(yaml.BaseLoader):
    pass


def strict_mapping(loader, node):
    result={}
    for keynode, valnode in node.value:
        key=loader.construct_object(keynode, deep=True)
        require(isinstance(key,str) and key not in result,"YAML duplicate or invalid key")
        result[key]=loader.construct_object(valnode,deep=True)
    return result


StrictLoader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,strict_mapping)


def git_blob(raw):
    return hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()


def validate_bridge(text):
    value=yaml.load(text,Loader=StrictLoader)
    require(set(value)=={"name","on","permissions","jobs"},"root")
    require(value["on"]=={
        "workflow_run":{"workflows":["Tests"],"types":["completed"]},
        "issue_comment":{"types":["created","edited","deleted"]}},"trigger")
    require(value["permissions"]=={"contents":"read","actions":"read","checks":"write",
        "issues":"read","pull-requests":"read"},"root permissions")
    require(set(value["jobs"])=={"resolve","quality-gate"},"jobs")
    resolve=value["jobs"]["resolve"]
    require(set(resolve)=={"name","if","runs-on","timeout-minutes","permissions",
        "outputs","steps"},"resolver shape")
    require(resolve["if"]==EXPECTED_IF,"event admission")
    require(resolve["runs-on"]=="ubuntu-latest" and resolve["timeout-minutes"]=="5",
        "bounded resolver")
    require(resolve["permissions"]=={"contents":"read","checks":"write",
        "pull-requests":"read"},"resolver permissions")
    require(resolve["outputs"]=={"head_sha":"${{ steps.revision.outputs.head_sha }}"},
        "resolver output")
    require(len(resolve["steps"])==1,"single resolver")
    step=resolve["steps"][0]
    require(set(step)=={"name","id","shell","env","run"} and step["id"]=="revision"
        and step["shell"]=="bash","step shape")
    require(step["env"]=={
        "GH_TOKEN":"${{ github.token }}","EVENT_NAME":"${{ github.event_name }}",
        "HEAD_SHA_INPUT":"${{ github.event.workflow_run.head_sha }}",
        "ISSUE_NUMBER":"${{ github.event.issue.number }}","REPOSITORY":"${{ github.repository }}"},
        "trusted metadata only")
    call=value["jobs"]["quality-gate"]
    require(set(call)=={"name","needs","concurrency","uses","with"} and
        call["needs"]=="resolve","required resolver success")
    require(call["uses"]=="altsun/agent-ops/.github/workflows/merge-gate.yml@"+PIN,
        "exact reusable")
    require(call["with"]=={"policy-revision":PIN,
        "head-sha":"${{ needs.resolve.outputs.head_sha }}"},"exact policy/head")
    require(call["concurrency"]=={"group":"merge-gate-${{ github.repository }}-${{ needs.resolve.outputs.head_sha }}",
        "cancel-in-progress":"true"},"concurrency")
    return step["run"]


def validate_inventory(local, canonical, ci):
    required=canonical["required_workflows"]
    require(canonical["repository"]=="altsun/forklens" and canonical["base_branch"]=="main"
        and canonical["schema_version"]==1 and len(required)==1,"canonical target")
    require(required[0]=={"id":"forklens-tests","workflow_id":470313304,"name":"Tests",
        "path":".github/workflows/ci.yml","file_sha256":CI_SHA,"required_jobs":["offline"]},
        "canonical workflow")
    require(hashlib.sha256(ci).hexdigest()==CI_SHA,"CI exact digest")
    require(canonical["local_profile"]=={"path":".github/merge-gate/profile.v1.json","required":True},
        "local path")
    require(local=={"schema_version":1,"repository":"altsun/forklens",
        "required_jobs":[{"workflow_path":".github/workflows/ci.yml","name":"offline"}],
        "test_commands":["npm test","npm run verify"],"coverage":None,
        "notes":"Existing Tests workflow and offline commands only. No new test, release, deployment, scanner, or branch-cleanup authority; Pages remains manual."},"local inventory")


def model_worlds():
    # Independent known-answer positives: only matching repo/id, run type PR
    # and exact workflow ID, OR issue_comment with PR marker + trusted association.
    # This is a bounded model, not a GitHub expression engine.
    axes=[("altsun/forklens","altsun/other"),(1513733717,1),
          ("workflow_run","issue_comment","pull_request_target","push"),
          ("pull_request","push"),(470313304,0),(False,True),
          ("OWNER","MEMBER","COLLABORATOR","CONTRIBUTOR","NONE")]
    admissible=set()
    base=("altsun/forklens",1513733717)
    for pr,assoc in itertools.product(axes[5],axes[6]):
        admissible.add(base+("workflow_run","pull_request",470313304,pr,assoc))
    for run_event,workflow,assoc in itertools.product(axes[3],axes[4],axes[6][:3]):
        admissible.add(base+("issue_comment",run_event,workflow,True,assoc))
    counts=[0,0,0,0]
    for world in itertools.product(*axes):
        repo,rid,event,run_event,wid,pr,assoc=world
        actual=(repo=="altsun/forklens" and rid==1513733717 and
                ((event=="workflow_run" and run_event=="pull_request" and wid==470313304)
                 or (event=="issue_comment" and pr and assoc in ("OWNER","MEMBER","COLLABORATOR"))))
        expected=world in admissible
        counts[0]+=1; counts[1]+=actual; counts[2]+=actual and not expected; counts[3]+=expected and not actual
    require(counts==[640,22,0,0],"finite model")
    return counts


FAKE_GH=r'''#!/bin/bash
set -eu
printf '%s\n' "$*" >> trace
if [[ "$#" == 4 && "$1" == api && "$2" == repos/altsun/forklens/pulls/27 && "$3" == --jq && "$4" == .head.sha ]]; then
  printf '%s\n' "$FAKE_SHA"; exit 0
fi
if [[ "$#" == 12 && "$1" == api && "$2" == repos/altsun/forklens/check-runs && "$3" == --method && "$4" == POST && "$5" == -f && "$6" == 'name=agent-ops / quality-gate' && "$7" == -f && "$8" == "head_sha=$FAKE_SHA" && "$9" == -f && "${10}" == status=in_progress && "${11}" == -f && "${12}" == "external_id=merge-gate:in-progress:$FAKE_SHA" ]]; then
  [[ "$FAKE_POST" == ok ]]; exit
fi
exit 98
'''


def test_shell(script):
    bash=os.environ.get("BOOTSTRAP_TEST_BASH") or shutil.which("bash")
    require(bash is not None,"bash is required")
    scenarios=[
        ("run", "workflow_run", SHA, "", "altsun/forklens", SHA, "ok", 0,1,0),
        ("comment", "issue_comment", "", "27", "altsun/forklens", SHA,"ok",0,1,1),
        ("invalid-sha","workflow_run","bad","","altsun/forklens",SHA,"ok",1,0,0),
        ("invalid-number","issue_comment","","x","altsun/forklens",SHA,"ok",1,0,0),
        ("wrong-repo","workflow_run",SHA,"","altsun/other",SHA,"ok",1,0,0),
        ("bad-readback","issue_comment","","27","altsun/forklens","bad","ok",1,0,1),
        ("post-failure","workflow_run",SHA,"","altsun/forklens",SHA,"fail",1,3,0),
    ]
    for label,event,head,issue,repo,fake_sha,post,exitcode,posts,gets in scenarios:
        with tempfile.TemporaryDirectory(prefix="forklens-bridge-inert-") as tmp:
            root=Path(tmp)
            bin_dir=root/"bin";bin_dir.mkdir()
            for name,body in (("gh",FAKE_GH),("sleep","#!/bin/bash\nexit 0\n")):
                x=bin_dir/name
                x.write_text(body,encoding="utf-8",newline="\n")
                x.chmod(0o700)
            env={k:os.environ[k] for k in ("SYSTEMROOT","WINDIR") if k in os.environ}
            env.update({"HOME":tmp,"TMP":tmp,"TEMP":tmp,"PATH":str(Path(bash).parent),
                "EVENT_NAME":event,"HEAD_SHA_INPUT":head,"ISSUE_NUMBER":issue,
                "REPOSITORY":repo,"GITHUB_OUTPUT":"output","FAKE_SHA":fake_sha,"FAKE_POST":post,
                "GH_TOKEN":"synthetic-not-a-credential"})
            # Never let bash reach a real gh: require exact synthetic commands.
            wrapper='export PATH="$PWD/bin:/usr/bin:/bin"\n[[ "$(command -v gh)" == "$PWD/bin/gh" && "$(command -v sleep)" == "$PWD/bin/sleep" ]] || exit 97\n'
            cp=subprocess.run([bash,"--noprofile","--norc","-c",wrapper+script],
                cwd=tmp,env=env,capture_output=True,timeout=15)
            traces=(root/"trace").read_text().splitlines() if (root/"trace").exists() else []
            require(cp.returncode==exitcode, f"{label} returned {cp.returncode}")
            require(len(traces)==posts+gets and sum("/check-runs" in x for x in traces)==posts
                and sum("/pulls/27" in x for x in traces)==gets,label+" trace")
            if exitcode==0:
                require((root/"output").read_text()==f"head_sha={SHA}\n",label+" output")
            else:
                require(not (root/"output").exists(),label+" no output")
    return len(scenarios)


def rejected(fn):
    try:
        fn()
    except (ValueError,yaml.YAMLError):
        return
    raise ValueError("mutant survived")


def main():
    require(git_blob(CANON.read_bytes())==PROFILE_BLOB,"canonical profile bytes")
    require(git_blob(CHECKER.read_bytes())==CHECKER_BLOB,"canonical checker bytes")
    canonical=json.loads(CANON.read_text())
    local=json.loads(PROFILE.read_text())
    # Git committed bytes avoid working-tree CRLF transformation.
    ci=subprocess.check_output(["git","-c","safe.directory="+ROOT.as_posix(),"-C",
        str(ROOT),"show","HEAD:.github/workflows/ci.yml"])
    validate_inventory(local,canonical,ci)
    text=BRIDGE.read_text()
    script=validate_bridge(text)
    counts=model_worlds()
    shell=test_shell(script)
    for old,new in (
        ('workflows: ["Tests"]','workflows: ["Tests", "Other"]'),
        ("checks: write","checks: read"),
        ("workflow_run.workflow_id == 470313304","workflow_run.workflow_id == 0"),
        ("github.event.issue.pull_request != null","github.event.issue.pull_request == null"),
        ("author_association == 'COLLABORATOR'","author_association == 'CONTRIBUTOR'"),
        ("policy-revision: "+PIN,"policy-revision: "+"0"*40),
        ("head-sha: ${{ needs.resolve.outputs.head_sha }}","head-sha: ${{ github.sha }}"),
        ("types: [created, edited, deleted]","types: [created]"),
        ("contents: read\n  actions","contents: write\n  actions"),
    ):
        require(old in text,"mutation location")
        rejected(lambda:validate_bridge(text.replace(old,new,1)))
    rejected(lambda:validate_inventory(local,canonical,ci+b"\n"))
    wrong=dict(local);wrong["required_jobs"]=[]
    rejected(lambda:validate_inventory(wrong,canonical,ci))
    for old,new in (
        ('[[ "$REPOSITORY" == "altsun/forklens" ]] || exit 1','true'),
        ('[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || exit 1','true'),
        ('post_in_progress || exit 1','post_in_progress || true'),
    ):
        require(script.count(old)==1,"shell mutation location")
        rejected(lambda:test_shell(script.replace(old,new)))
    print(f"bounded model {counts[0]} worlds, {counts[1]} admits FP/FN={counts[2]}/{counts[3]}; "
          f"{shell} actual inert bash resolver controls; 14 killed mutations; no real GitHub calls")


if __name__=="__main__":
    main()
