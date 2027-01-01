#!/usr/bin/env python3
"""File-size budget report: files over 1500 lines are reported (not a
failure) until the budget is met. Rule: every round extracts at least one
topical module from each giant file; no file may grow past the budget
without a split plan in the roadmap."""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUDGET = 1500
rows = []
for base in ["client/src", "server/src"]:
    for path in sorted((ROOT / base).rglob("*")):
        if path.suffix in (".ts", ".tsx"):
            lines = len(path.read_text().splitlines())
            rows.append((lines, str(path.relative_to(ROOT))))
for lines, rel in sorted(rows, reverse=True):
    mark = "OVER BUDGET" if lines > BUDGET else "ok"
    print(f"{lines:6d}  {rel}  [{mark}]")
over = [r for r in rows if r[0] > BUDGET]
print(f"CHECK-FILE-SIZE: {len(over)} file(s) over {BUDGET}-line budget (report only)")
