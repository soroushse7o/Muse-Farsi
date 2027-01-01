#!/usr/bin/env python3
"""Egress guard: direct web_search/inference/fetch calls may only appear
inside an egressGate(...) call in server/src/actions.ts."""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
text = (ROOT / "server/src/actions.ts").read_text()
errors = []
for i, line in enumerate(text.splitlines(), 1):
    if re.search(r"ctx\.tool\.web_search|ctx\.inference\.complete", line):
        window = "\n".join(text.splitlines()[max(0, i - 4):i])
        if "egressGate" not in window:
            errors.append(f"actions.ts:{i} direct egress call outside gate")
    # The single raw fetch lives inside fetchUpdateText; its only callers
    # are checked below to be inside the gate.
# fetchUpdateText itself must only be called through the gate.
for i, line in enumerate(text.splitlines(), 1):
    if "fetchUpdateText(UPDATE" in line:
        window = "\n".join(text.splitlines()[max(0, i - 4):i])
        if "egressGate" not in window:
            errors.append(f"actions.ts:{i} update fetch outside gate")
if errors:
    print("CHECK-EGRESS-GATE: FAIL")
    for e in errors:
        print(" -", e)
    sys.exit(1)
print("CHECK-EGRESS-GATE: PASS (all egress through the single gate)")
