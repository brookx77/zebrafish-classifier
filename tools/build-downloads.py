#!/usr/bin/env python3
"""Rebuild both runnable downloads and their checksums from the public checkout."""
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


def main():
    if (KIT / FILES[-1]).read_bytes() != (WEB / "assets/model.bin").read_bytes():
        raise ValueError("The Python and browser models differ")
    checksums(KIT, FILES)
    with ZipFile(DOWNLOADS / (PACKAGE + ".zip"), "w") as z:
        for name in (*FILES, "SHA256SUMS"):
            z.writestr(ZipInfo(PACKAGE + "/" + name), (KIT / name).read_bytes(), ZIP_DEFLATED)
    subprocess.run([sys.executable, str(ROOT / "tools/build-offline.py")], check=True)
    checksums(DOWNLOADS, ("DanioType-Offline-Web.zip", PACKAGE + ".zip",
                          "starter-10x.zip", "survey-10x.zip", "DanioType-v0.29-Source.zip"))


if __name__ == "__main__":
    main()
