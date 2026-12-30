#!/usr/bin/env python3
"""Bundle docs/ for local file:// use. Run python3 tools/build-offline.py [docs]."""
import argparse
import base64
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo


NAME = "DanioType-Offline-Web"
DOWNLOADS = ("DanioType-Python-024.zip", "starter-10x.zip", "survey-10x.zip", "DanioType-v0.29-Source.zip", "genes-029.txt", "DanioType-CLI-029.zip")


def render(docs):
    def source(name):
        return (docs / name).read_text(encoding="utf-8")

    def encoded(name):
        return base64.b64encode((docs / name).read_bytes()).decode("ascii")

    html = source("index.html")
    html, count = re.subn(r'<a\b[^>]*\bid="browser-download"[^>]*>.*?</a>', "",
                          html, flags=re.DOTALL)
    if count != 1 or NAME + ".zip" in html:
        raise ValueError("Expected one offline download link")
    for path, mime in (("mark.svg", "image/svg+xml"), ("assets/zebrafish.webp", "image/webp")):
        html = html.replace('"' + path + '"', f'"data:{mime};base64,{encoded(path)}"')

    style = source("style.css")
    if "</style" in style.lower():
        raise ValueError("Unexpected closing style tag in CSS")
    css_tag = '<link rel="stylesheet" href="style.css">'
    app_tag = '<script src="app.js" defer></script>'
    if html.count(css_tag) != 1 or html.count(app_tag) != 1:
        raise ValueError("Update the stylesheet and app tags in the bundler")
    html = html.replace(css_tag, f"<style>\n{style}\n</style>")

    data = {
        "worker": "\n;\n".join(source(path) for path in ("engine.js", "matrix.js", "bundles.js", "core.js", "specialists.js", "compact.js", "worker.js")),
        "model": encoded("assets/model.bin"),
        "extra": encoded("assets/compact029.bin"),
        "fixtures": {key: json.loads(source(f"examples/{key}.json")) for key in ("starter", "survey")},
    }
    # The HTML parser processes script end tags even inside JavaScript strings.
    payload = json.dumps(data, separators=(",", ":")).replace("<", r"\u003c")
    app = re.sub(r"<(?=/?script\b|!--)", lambda _: r"\x3c", source("app.js"), flags=re.I)
    scripts = f"<script>window.DANIOTYPE_OFFLINE={payload};</script>\n<script>\n{app}\n</script>"
    return html.replace(app_tag, scripts).encode("utf-8")


def build(docs):
    downloads = docs / "downloads"
    target = downloads / (NAME + ".zip")
    # Keep the previous bundle intact on failure and omit timestamps for repeat builds.
    with TemporaryDirectory(dir=downloads) as tmp:
        path = Path(tmp) / target.name
        with ZipFile(path, "w") as archive:
            archive.writestr(ZipInfo(f"{NAME}/index.html"), render(docs), ZIP_DEFLATED)
            archive.writestr(ZipInfo(f"{NAME}/research.html"), (docs / "research.html").read_bytes(), ZIP_DEFLATED)
            for name in DOWNLOADS:
                archive.writestr(ZipInfo(f"{NAME}/downloads/{name}"),
                                 (downloads / name).read_bytes(), ZIP_STORED)
        path.replace(target)
    return target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("docs", nargs="?", type=Path, default=Path(__file__).resolve().parents[1] / "docs")
    print(build(parser.parse_args().docs))
