"""Check reachable Git history and release assets without printing credential values."""
import argparse
import io
from pathlib import Path
import re
import subprocess
import sys
import zipfile

PATTERN = re.compile(rb"sk-[A-Za-z0-9_-]{16,}|(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16}|-----BEGIN (?:OPENSSH |RSA |EC )?PRIVATE KEY-----")
PRIVATE_FILES = {"provider-preset.txt", "personal.p12", "store.pass", ".env"}
def check(label, data):
    if PATTERN.search(data) or PATTERN.search(data.replace(b"\0", b"")) or Path(label).name in PRIVATE_FILES:
        raise ValueError("Suspected credential in "+label)
    if data.startswith(b"PK\x03\x04"):
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            for item in archive.infolist():
                if not item.is_dir():
                    check(label+"/"+item.filename, archive.read(item))

def audit_history():
    cmd = ["git", "rev-list", "--objects", "--all", "--reflog"]
    objects = subprocess.check_output(cmd).decode("utf-8").splitlines()
    for item in objects:
        oid, _, path = item.partition(" ")
        data = subprocess.check_output(["git", "cat-file", "-p", oid])
        check(path or oid, data)
    return len(objects)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("files", nargs="*", type=Path)
    args = parser.parse_args()
    try:
        n = audit_history()
        for path in args.files:
            check(str(path), path.read_bytes())
    except ValueError as error:
        sys.exit(str(error))
    print(f"PASS: {n} Git objects and {len(args.files)} release files scanned")
