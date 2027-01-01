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

fa = version.translate(str.maketrans("0123456789.", "۰۱۲۳۴۵۶۷۸۹٫"))
readme = (ROOT / "README.md").read_text()
if f"نسخهٔ اپ `{version}`" not in readme:
    errors.append("README version line does not name the current version")
changelog = (ROOT / "CHANGELOG.md").read_text()
first_heading = next((l for l in changelog.splitlines() if l.startswith("## ")), "")
if version not in first_heading and fa not in first_heading:
    errors.append("CHANGELOG top heading does not name the current version")
spec = (ROOT / "spec/BUILD-SPEC.md").read_text()
if f"## نسخه‌ی {fa}" not in spec and version not in spec.splitlines()[:5].__str__():
    errors.append("BUILD-SPEC version section missing for current version")
for rel in ["README.md", "CONTRIBUTING.md"]:
    text = (ROOT / rel).read_text()
    if "CI" in text and "تایپ‌چک" in text and "ممکن نیست" not in text and "نمی‌تواند" not in text:
        errors.append(f"{rel} may claim CI runs typecheck")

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
