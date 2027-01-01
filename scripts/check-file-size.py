#!/usr/bin/env python3
"""File-size ratchet: a file may never exceed its recorded baseline in
scripts/file-size-baseline.json; baselines only lower as modules are
extracted. Budget goal remains 1500 lines per file."""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
baseline = json.loads((ROOT / "scripts/file-size-baseline.json").read_text())
errors = []
for base in ["client/src", "server/src"]:
    for path in sorted((ROOT / base).rglob("*")):
        if path.suffix not in (".ts", ".tsx"):
            continue
        rel = str(path.relative_to(ROOT))
        lines = len(path.read_text().splitlines())
        limit = baseline.get(rel, 1500)
        mark = "OVER BASELINE" if lines > limit else "ok"
        print(f"{lines:6d}  {rel}  [baseline {limit}, {mark}]")
        if lines > limit:
            errors.append(f"{rel} grew to {lines} > baseline {limit}; extract a module instead")
if errors:
    print("CHECK-FILE-SIZE: FAIL")
    for e in errors:
        print(" -", e)
    sys.exit(1)
print("CHECK-FILE-SIZE: PASS (ratchet holds)")
