"""Gets the weights of online_amt from their original repository (179 MB), and
its code for check.py. Whatever is not the file we know, is thrown away.

    .venv/bin/python tools/network/fetch.py

NOTE: The files stay on your computer, and Git ignores them. The weights were
trained on recordings with a non-commercial license: see docs/LICENSES.md.
"""

import shutil
import urllib.request
from pathlib import Path

from checkpoint import sha256
from paths import CHECKPOINT, CHECKPOINT_SHA256, CHECKPOINT_URL, ORIGINAL, ORIGINAL_SHA256, ORIGINAL_URL


def fetch(url: str, path: Path, expected: str) -> None:
    if path.exists() and sha256(path) == expected:
        print(f"Already there: {path}")
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    print(f"Getting {url}")
    part = path.with_name(path.name + ".part")
    with urllib.request.urlopen(url, timeout=60) as response, open(part, "wb") as file:
        shutil.copyfileobj(response, file, 1 << 20)
    found = sha256(part)
    if found != expected:
        part.unlink()
        raise SystemExit(f"Not the file we know: its SHA-256 is {found}, not {expected}.")
    part.replace(path)
    print(f"Checked: {path}")


if __name__ == "__main__":
    fetch(CHECKPOINT_URL, CHECKPOINT, CHECKPOINT_SHA256)
    for name, expected in ORIGINAL_SHA256.items():
        fetch(f"{ORIGINAL_URL}/{name}", ORIGINAL / name, expected)
