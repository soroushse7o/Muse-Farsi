#!/usr/bin/env python3
"""Release guard: version identical in all five places and no direct-send
path in source. Run manually or from CI; exits non-zero on any mismatch."""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
errors = []

pkg = json.loads((ROOT / "package.json").read_text())
version = pkg["version"]

actions = (ROOT / "server/src/actions.ts").read_text()
m = re.search(r'APP_VERSION = "([^"]+)"', actions)
if not m or m.group(1) != version:
    errors.append(f"APP_VERSION {m.group(1) if m else '?'} != package.json {version}")

for rel in ["README.md", "spec/BUILD-SPEC.md", "CHANGELOG.md"]:
    text = (ROOT / rel).read_text()
    fa = version.translate(str.maketrans("0123456789.", "۰۱۲۳۴۵۶۷۸۹٫"))
    if version not in text and fa not in text:
        errors.append(f"{rel} does not mention version {version}")

for path in list((ROOT / "client/src").rglob("*.tsx")) + list((ROOT / "server/src").rglob("*.ts")):
    text = path.read_text()
    if "spawnTask" in text:
        errors.append(f"direct-send path found in {path.relative_to(ROOT)}")

if errors:
    print("CHECK-VERSION: FAIL")
    for e in errors:
        print(" -", e)
    sys.exit(1)
print(f"CHECK-VERSION: PASS (version {version} everywhere, no direct-send)")
