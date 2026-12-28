"""Validate exact caller projection and finite event model; no workflow/scan execution."""
import hashlib
import itertools
import json
import re
import subprocess
import sys
from pathlib import Path

REPO = 'forklens'
BASE = '3455c8ea344660c5cb8fc8a4faf83eb3a0df52ef'
CENTRAL = 'scancode-license-receipt.yml'
PIN = '1f0bf2fbaf1afc81efdcac07a7946a653db6eee8'
OLD_PIN = 'bb830280b037faf31b94c54a2b8bad62ab4daed9'
CENTRAL_BLOB = 'e6cd1f115231d3292b05fc287b1599a88ee58617'
CALLER = ".github/workflows/scancode-license-inventory.yml"
SELF = "verification/scancode-caller/check.py"
RECEIPT = "verification/scancode-caller/README.md"
EXPECTED_PATHS = {CALLER, SELF, RECEIPT}
BASE_BLOBS = {CALLER: '646d3e85d4e26d852c3920a6cf32602b7427d38b',
              SELF: '0b53ab9021ccf179200bf0f0c296a8d76a68829b',
              RECEIPT: 'a4b986f211c2f5d4aca9da1d50afddcf5d40600b'}
ROOT = Path(__file__).resolve().parents[2]
SHA = re.compile(r"[0-9a-f]{40}\Z")

def require(ok, label):
    if not ok:
        raise SystemExit(label)

def git(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args], stderr=subprocess.DEVNULL)

def expected():
    return ("""name: ScanCode license inventory (advisory)
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
jobs:
  inventory:
    if: >-
      github.repository == 'altsun/%s' &&
      github.repository_owner == 'altsun' &&
      github.event.repository.full_name == 'altsun/%s' &&
      github.ref == 'refs/heads/main' &&
      github.event.repository.default_branch == 'main' &&
      (github.event_name == 'push' || github.event_name == 'workflow_dispatch') &&
      toJSON(github.event.repository.private) == 'false' &&
      toJSON(github.event.repository.fork) == 'false'
    uses: altsun/agent-ops/.github/workflows/%s@%s
""" % (REPO, REPO, CENTRAL, PIN)).encode("ascii")

def accepted(data, paths):
    return paths == EXPECTED_PATHS and data == expected()

def oid(raw):
    return hashlib.sha1(f"blob {len(raw)}\0".encode() + raw, usedforsecurity=False).hexdigest()

def repin_preserved(previous, current, prior_receipt, new_receipt, previous_checker):
    # Same caller bytes except one immutable SHA, exact prior evidence retained.
    return (oid(previous) == BASE_BLOBS[CALLER]
            and oid(prior_receipt) == BASE_BLOBS[RECEIPT]
            and oid(previous_checker) == BASE_BLOBS[SELF]
            and previous.count(OLD_PIN.encode()) == 1
            and PIN.encode() not in previous
            and previous.replace(OLD_PIN.encode(), PIN.encode(), 1) == current
            and new_receipt.startswith(prior_receipt + b"\n")
            and len(new_receipt) > len(prior_receipt) + 1)

def preservation_controls(previous, current, prior_receipt, new_receipt, previous_checker):
    alternatives = {
        "stale-prior-pin": (previous, previous, prior_receipt, new_receipt, previous_checker),
        "tampered-base-workflow": (previous + b"\n", current, prior_receipt, new_receipt, previous_checker),
        "changed-caller-guard": (previous, current.replace(b"contents: read", b"contents: write"),
                                 prior_receipt, new_receipt, previous_checker),
        "tampered-old-receipt": (previous, current, prior_receipt + b"\n", new_receipt, previous_checker),
        "lost-old-receipt": (previous, current, prior_receipt, b"replacement", previous_checker),
        "missing-new-receipt": (previous, current, prior_receipt, prior_receipt, previous_checker),
        "tampered-old-checker": (previous, current, prior_receipt, new_receipt, previous_checker+b"\n"),
    }
    require(all(not repin_preserved(*args) for args in alternatives.values()),
            "preservation control failed")
    return sorted(alternatives)

def guard(world, mutant=None):
    event, ref, default, repo, owner, payload, private, fork = world
    checks = {
        "event": event in ("push", "workflow_dispatch"),
        "ref": ref == "refs/heads/main",
        "default": default == "main",
        "repo": repo == "altsun/" + REPO,
        "owner": owner == "altsun",
        "payload": payload == "altsun/" + REPO,
        "private": json.dumps(private) == "false",
        "fork": json.dumps(fork) == "false",
    }
    if mutant in checks:
        checks[mutant] = True
    if mutant == "loose-private":
        checks["private"] = private is None or private is False
    if mutant == "loose-fork":
        checks["fork"] = fork is None or fork is False
    return all(checks.values())

def oracle(world):
    # Literal known-answer tuples in documented field order; independent of guard().
    expected_rows = (
        ("push", "refs/heads/main", "main", "altsun/" + REPO, "altsun",
         "altsun/" + REPO, False, False),
        ("workflow_dispatch", "refs/heads/main", "main", "altsun/" + REPO, "altsun",
         "altsun/" + REPO, False, False),
    )
    return world in expected_rows

def finite():
    ident = ("altsun/" + REPO, "outside/other", None)
    axes = (
        ("push", "workflow_dispatch", "pull_request", "pull_request_target", "schedule", "other"),
        ("refs/heads/main", "refs/heads/topic", "refs/tags/v1"),
        ("main", "other", None), ident, ("altsun", "outside", None), ident,
        (False, True, None), (False, True, None),
    )
    mutants = ("event", "ref", "default", "repo", "owner", "payload", "private", "fork",
               "loose-private", "loose-fork")
    detections = dict.fromkeys(mutants, 0)
    worlds = admitted = fp = fn = 0
    for w in itertools.product(*axes):
        e = oracle(w)
        actual = guard(w)
        worlds += 1
        admitted += int(actual)
        fp += int(actual and not e)
        fn += int(not actual and e)
        for m in mutants:
            detections[m] += int(guard(w, m) != e)
    require((worlds, admitted, fp, fn) == (13122, 2, 0, 0), "finite oracle mismatch")
    require(all(detections.values()), "undetected guard mutant")
    return {"worlds": worlds, "admitted": admitted, "fp": fp, "fn": fn,
            "modeled_mutation_detections": detections}

def controls(data, paths):
    changes = {
        "mutable-pin": data.replace(PIN.encode(), b"main"),
        "wrong-pin": data.replace(PIN.encode(), (b"0" if PIN[0] != "0" else b"1") + PIN[1:].encode()),
        "extra-trigger": data.replace(b"  workflow_dispatch:", b"  pull_request:\n  workflow_dispatch:"),
        "wrong-branch": data.replace(b"branches: [main]", b"branches: [topic]"),
        "wrong-repository": data.replace(("altsun/" + REPO).encode(), b"outside/other"),
        "missing-public-guard": data.replace(b"      toJSON(github.event.repository.private) == 'false' &&\n", b""),
        "missing-fork-guard": data.replace(b"      toJSON(github.event.repository.fork) == 'false'\n", b""),
        "write-permission": data.replace(b"contents: read", b"contents: write"),
        "arbitrary-input": data + b"    with:\n      ref: topic\n",
        "secret-inheritance": data + b"    secrets: inherit\n",
        "raw-artifact-step": data + b"    steps:\n      - uses: actions/upload-artifact@main\n",
    }
    require(all(v != data and not accepted(v, paths) for v in changes.values()), "byte control failed")
    require(not accepted(data, paths - {CALLER}), "missing-path control failed")
    require(not accepted(data, paths | {"AGENTS.md"}), "extra-path control failed")
    return sorted(changes) + ["missing-path", "extra-path"]

def main():
    require(__debug__, "caller verifier requires assertions enabled")
    require(SHA.fullmatch(BASE) and SHA.fullmatch(PIN), "invalid literal identity")
    require(len(sys.argv) <= 2, "expected --staged or exact candidate SHA or HEAD")
    arg = sys.argv[1] if len(sys.argv) == 2 else "HEAD"
    staged = arg == "--staged"
    if staged:
        require(git("rev-parse", "HEAD").decode().strip() == BASE, "staged base mismatch")
        diff = git("diff", "--cached", "--name-only", "-z", BASE)
        prefix = ":"
    else:
        require(arg == "HEAD" or SHA.fullmatch(arg), "exact candidate required")
        require(git("rev-parse", arg + "^").decode().strip() == BASE, "candidate base mismatch")
        diff = git("diff", "--name-only", "-z", BASE, arg)
        prefix = arg + ":"
    paths = set(filter(None, diff.decode("utf-8").split("\0")))
    # All three files already exist in the exact reviewed base, not new adoption.
    for path, blob in BASE_BLOBS.items():
        require(git("rev-parse", BASE + ":" + path).decode().strip() == blob,
                "prior source identity mismatch")
    previous = git("show", BASE + ":" + CALLER)
    prior_receipt = git("show", BASE + ":" + RECEIPT)
    previous_checker = git("show", BASE + ":" + SELF)
    data = git("show", prefix + CALLER)
    new_receipt = git("show", prefix + RECEIPT)
    require(repin_preserved(previous, data, prior_receipt, new_receipt, previous_checker),
            "repin or historical evidence preservation mismatch")
    require(accepted(data, paths), "exact caller bytes or changed paths mismatch")
    result = finite()
    names = controls(data, paths) + preservation_controls(
        previous, data, prior_receipt, new_receipt, previous_checker)
    result.update({"status": "PASS", "repo": REPO, "base": BASE,
                   "central_file": CENTRAL, "central_pin": PIN,
                   "prior_central_pin": OLD_PIN, "central_workflow_blob": CENTRAL_BLOB,
                   "prior_caller_blob": BASE_BLOBS[CALLER],
                   "prior_receipt_blob": BASE_BLOBS[RECEIPT], "historical_receipt_preserved": True,
                   "workflow_sha256": hashlib.sha256(data).hexdigest(),
                   "positive": 1, "negative": len(names), "negative_controls": names,
                   "changed_paths": sorted(paths),
                   "scope": "exact local caller bytes and finite model; no workflow execution"})
    print(json.dumps(result, sort_keys=True))

if __name__ == "__main__":
    main()
