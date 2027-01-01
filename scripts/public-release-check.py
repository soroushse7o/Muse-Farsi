#!/usr/bin/env python3
"""Public-release gate for Muse-Farsi.

Checks the repository contents without installing the Muse SDK:
license, docs, version consistency, JSON validity, and the absence of
secrets/personal data/local artifacts.

Exit code 0 = PASS, 1 = one or more failures.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FAIL: list[str] = []


def check(cond: bool, message: str) -> None:
    if not cond:
        FAIL.append(message)


def fa_digits(value: str) -> str:
    value = value.translate(
        str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
    )
    return value.replace("\u066b", ".").replace("\u066c", ".")


def tracked_files() -> list[str]:
    try:
        out = subprocess.check_output(
            ["git", "-C", str(ROOT), "ls-files"], text=True, stderr=subprocess.DEVNULL
        )
        return [line for line in out.splitlines() if line]
    except Exception:
        return [str(p.relative_to(ROOT)) for p in ROOT.rglob("*") if p.is_file()]


def main() -> int:
    required = [
        "LICENSE",
        "README.md",
        "package.json",
        "space.json",
        "docs/PUBLIC-RELEASE.md",
        "docs/TESTING.md",
        "spec/BUILD-SPEC.md",
    ]
    for rel in required:
        check((ROOT / rel).is_file(), f"missing required file: {rel}")

    license_text = (ROOT / "LICENSE").read_text(encoding="utf-8") if (ROOT / "LICENSE").is_file() else ""
    check("MIT License" in license_text, "LICENSE is not the MIT license")
    check("soroushse7o" in license_text, "LICENSE has no copyright holder")

    readme = (ROOT / "README.md").read_text(encoding="utf-8") if (ROOT / "README.md").is_file() else ""
    check("MIT" in readme, "README does not mention the MIT license")
    check("Muse-Farsi" in readme, "README does not mention the public repository")
    check("عمومی" in readme or "public" in readme.lower(), "README does not state public-release status")

    # JSON validity and version consistency
    try:
        pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    except Exception as exc:
        pkg = {}
        FAIL.append(f"package.json is not valid JSON: {exc}")
    version = str(pkg.get("version", ""))
    check(bool(version), "package.json has no version")
    if version:
        check(version in fa_digits(readme), f"README does not mention app version {version}")
        changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8") if (ROOT / "CHANGELOG.md").is_file() else ""
        check(version in fa_digits(changelog), f"CHANGELOG.md does not mention version {version}")

    for rel in ("space.json", "drizzle/meta/_journal.json"):
        p = ROOT / rel
        if p.is_file():
            try:
                json.loads(p.read_text(encoding="utf-8"))
            except Exception as exc:
                FAIL.append(f"{rel} is not valid JSON: {exc}")

    # No local/secret material tracked
    files = tracked_files()
    forbidden_prefixes = (".env", "app.db", "node_modules/", "client/dist/", "server/dist/")
    for rel in files:
        name = Path(rel).name
        if rel in forbidden_prefixes or name.startswith(".env.") or name.endswith((".db", ".db-shm", ".db-wal")):
            FAIL.append(f"local/secret file tracked: {rel}")
        if rel.startswith("node_modules/") or rel.startswith("client/dist/") or rel.startswith("server/dist/"):
            FAIL.append(f"build dependency/output tracked: {rel}")

    blob = "\n".join(
        (ROOT / rel).read_text(encoding="utf-8", errors="ignore")
        for rel in files
        if rel != "scripts/public-release-check.py" and (ROOT / rel).is_file()
    )
    secret_patterns = {
        "GitHub PAT": r"ghp_[A-Za-z0-9]{20,}",
        "GitHub fine-grained PAT": r"github_pat_[A-Za-z0-9_]{20,}",
        "AWS key": r"AKIA[0-9A-Z]{16}",
        "private key": r"BEGIN (RSA |OPENSSH |EC )?PRIVATE KEY",
    }
    for label, pattern in secret_patterns.items():
        if re.search(pattern, blob):
            FAIL.append(f"possible secret ({label}) in tracked files")

    email = re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", blob)
    check(email is None, f"possible email address in tracked files: {email.group(0) if email else ''}")
    phone = re.search(r"(\+98|0)[1-9][0-9]{9}", blob)
    check(phone is None, f"possible phone number in tracked files: {phone.group(0) if phone else ''}")

    gitignore = (ROOT / ".gitignore").read_text(encoding="utf-8") if (ROOT / ".gitignore").is_file() else ""
    for needed in (".env", "*.db", "node_modules/"):
        check(needed in gitignore, f".gitignore does not cover {needed}")

    if FAIL:
        for item in FAIL:
            print("FAIL", item)
        print(f"PUBLIC RELEASE: {len(FAIL)} problem(s)")
        return 1

    print("PUBLIC RELEASE: PASS")
    print(f"  files tracked: {len(files)}")
    print(f"  version: {version or 'n/a'}")
    print("  license: MIT")
    print("  secrets/personal data/local artifacts: none found")
    return 0


if __name__ == "__main__":
    sys.exit(main())