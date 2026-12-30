#!/usr/bin/env python3
"""Rebuild the web, Node.js and Python packages and their checksums from the public checkout."""
from hashlib import sha256
from pathlib import Path
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
KIT = ROOT / "classifier"
WEB = ROOT / "docs"
DOWNLOADS = WEB / "downloads"
PACKAGE = "DanioType-Python-024"
FILES = ("README.md", "example/barcodes.tsv", "example/expected.csv",
         "example/features.tsv", "example/matrix.mtx", "daniotype.py", "portable024.json.gz")


def checksums(folder, files):
    rows = [f"{sha256((folder / f).read_bytes()).hexdigest()}  {f}\n" for f in files]
    (folder / "SHA256SUMS").write_bytes("".join(rows).encode("ascii"))


def node_package():
    name = "DanioType-CLI-029"
    files = (
        "CLI.md", "daniotype.cjs", "MODEL.md", "research/COMPACT.md",
        "research/by-study.csv", "research/by-type.csv", "media/performance.svg",
        "tests/test-compact.cjs", "docs/downloads/genes-029.txt",
        "docs/examples/starter.json", "docs/examples/survey.json",
        "docs/assets/model.bin", "docs/assets/compact029.bin",
        "docs/engine.js", "docs/bundles.js", "docs/matrix.js",
        "docs/core.js", "docs/specialists.js", "docs/compact.js"
    )
    with ZipFile(DOWNLOADS / (name + ".zip"), "w") as archive:
        for path in files:
            archive.writestr(ZipInfo(name + "/" + path), (ROOT / path).read_bytes(), ZIP_DEFLATED)


def main():
    if (KIT / FILES[-1]).read_bytes() != (WEB / "assets/model.bin").read_bytes():
        raise ValueError("The Python and browser models differ")
    checksums(KIT, FILES)
    with ZipFile(DOWNLOADS / (PACKAGE + ".zip"), "w") as z:
        for name in (*FILES, "SHA256SUMS"):
            z.writestr(ZipInfo(PACKAGE + "/" + name), (KIT / name).read_bytes(), ZIP_DEFLATED)
    node_package()
    subprocess.run([sys.executable, str(ROOT / "tools/build-offline.py")], check=True)
    checksums(DOWNLOADS, ("DanioType-Offline-Web.zip", PACKAGE + ".zip",
                          "starter-10x.zip", "survey-10x.zip", "DanioType-v0.29-Source.zip",
                          "genes-029.txt", "DanioType-CLI-029.zip"))


if __name__ == "__main__":
    main()
