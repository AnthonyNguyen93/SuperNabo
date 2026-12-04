"""Check the two handoff headers and keep the workflow's protected files read-only."""

import os
import re
import subprocess
import sys
from pathlib import Path

TASK = "docs/collab/NEXT_TASK.md"
REPORT = "docs/collab/CODEX_REPORT.md"
PROTECTED = {TASK, "docs/collab/MASTER_SPEC.md"}


def header(path):
    try:
        lines = Path(path).read_text(encoding="utf-8-sig").splitlines()
    except FileNotFoundError:
        return {}
    result = {}
    for line in lines[:12]:
        if not line.strip():
            if result:
                break
            continue
        match = re.fullmatch(r"(ROUND|STATUS):\s*(.+?)\s*", line)
        if match:
            key, value = match.groups()
            if key in result:
                raise SystemExit(f"Duplicate {key} in {path}")
            result[key] = value
    return result


def round_number(data):
    value = data.get("ROUND", "")
    return int(value) if re.fullmatch(r"[1-9][0-9]{0,5}", value) else None


def git(*args):
    return subprocess.check_output(["git", *args])


def inspect():
    task = header(TASK)
    if task.get("STATUS") != "READY_FOR_CODEX":
        print("No pending handoff. Skipping Codex.")
        return
    current = round_number(task)
    previous = round_number(header(REPORT))
    if current is None or previous is None:
        raise SystemExit("Expected valid ROUND headers before starting Codex.")
    if current <= previous:
        print(f"Round {current} already has a report (last reported round: {previous}).")
        return
    with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as output:
        output.write(f"round={current}\nbase={git('rev-parse', 'HEAD').decode().strip()}\n")
    print(f"Ready for Codex: round {current}.")


def validate(base, expected):
    if git("rev-parse", "HEAD").decode().strip() != base:
        raise SystemExit("Codex must leave HEAD at the checked-out commit.")
    task = header(TASK)
    report = header(REPORT)
    if task.get("STATUS") != "READY_FOR_CODEX" or round_number(task) != expected:
        raise SystemExit("Auditor handoff no longer matches this run.")
    if report.get("STATUS") != "READY_FOR_AUDIT" or round_number(report) != expected:
        raise SystemExit(f"Expected READY_FOR_AUDIT for round {expected}.")
    paths = git("diff", "--cached", "--name-only", "--no-renames", "-z", base, "--").split(b"\0")
    for raw in filter(None, paths):
        path = os.fsdecode(raw)
        if (
            path in PROTECTED
            or path.startswith(("data/", "."))
            or any(part.startswith(".") for part in path.split("/"))
        ):
            raise SystemExit(f"Protected path changed: {path!r}")
        entry = git("--literal-pathspecs", "ls-files", "--stage", "-z", "--", path)
        if entry and not entry.startswith((b"100644 ", b"100755 ")):
            raise SystemExit(f"Only regular files may be published: {path!r}")
        if not entry and path.startswith("scripts/test-"):
            raise SystemExit(f"Existing test removed: {path!r}")
    if os.fsencode(REPORT) not in paths:
        raise SystemExit("The round must update CODEX_REPORT.md.")
    subprocess.run(["git", "diff", "--cached", "--check", base, "--"], check=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["inspect"]:
        inspect()
    elif len(sys.argv) == 4 and sys.argv[1] == "validate":
        validate(sys.argv[2], int(sys.argv[3]))
    else:
        raise SystemExit("usage: round.py inspect | validate BASE EXPECTED_ROUND")
