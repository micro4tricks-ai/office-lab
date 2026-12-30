"""Writes packs.json: the fixed versions, sizes and checksums of the engine packs.

python make-packs.py <folder with the downloaded files>   (the names are in FILES below)
Change a version here, download the new files, check them against the maker's own checksums, run again.
"""
import hashlib
import json
import sys
import urllib.request
from pathlib import Path

cache = Path(sys.argv[1])
GH = "https://github.com"
# The archive keeps every version but is one server; "stable" has many mirrors but drops old versions.
LO_STABLE = "https://download.documentfoundation.org/libreoffice/stable/26.8.3"
LO = "https://downloadarchive.documentfoundation.org/libreoffice/old/26.8.3.1"
FF = f"{GH}/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-11-30-12-45/ffmpeg-n9.1-7-gb19b76de55"
PY = f"{GH}/astral-sh/python-build-standalone/releases/download/20261215/cpython-3.13.18%2B20261215-x86_64"
GS = f"{GH}/ArtifexSoftware/ghostpdl-downloads/releases/download/gs10081"
QPDF = f"{GH}/qpdf/qpdf/releases/download/v12.4.3/qpdf-12.4.3"
SEVEN = f"{GH}/ip7z/7zip/releases/download/26.06/7z2606"


def file(url, local, *mirrors):
    p = cache / local
    h = hashlib.sha256(p.read_bytes()).hexdigest()
    return {"url": url, "name": url.split("/")[-1].replace("%2B", "+"), "size": p.stat().st_size, "sha256": h, **({"mirrors": list(mirrors)} if mirrors else {})}


def wheels(folder):
    out = []
    for p in sorted((cache / folder).glob("*.whl")):
        name, version = p.name.split("-")[:2]
        with urllib.request.urlopen(f"https://pypi.org/pypi/{name}/{version}/json", timeout=30) as r:
            urls = json.load(r)["urls"]
        url = next(u for u in urls if u["filename"] == p.name)
        f = file(url["url"], f"{folder}/{p.name}")
        assert f["sha256"] == url["digests"]["sha256"], p.name
        out.append(f)
    return out


PACKS = {
    "office": {
        "name": "LibreOffice", "version": "26.8.3.1", "licence": "MPL-2.0", "home": "https://www.libreoffice.org",
        "win32": {"unpacked": 1530, "files": [file(f"{LO}/win/x86_64/LibreOffice_26.8.3.1_Win_x86-64.msi", "LibreOffice_26.8.3_Win_x86-64.msi", f"{LO_STABLE}/win/x86_64/LibreOffice_26.8.3_Win_x86-64.msi")]},
        "linux": {"unpacked": 800, "files": [file(f"{LO}/deb/x86_64/LibreOffice_26.8.3.1_Linux_x86-64_deb.tar.gz", "lo-linux.tar.gz", f"{LO_STABLE}/deb/x86_64/LibreOffice_26.8.3_Linux_x86-64_deb.tar.gz")]},
    },
    "pdf": {
        "name": "Ghostscript, qpdf", "version": "10.08.1-12.4.3", "licence": "AGPL-3.0, Apache-2.0", "home": "https://ghostscript.com",
        # 7-Zip opens Ghostscript's own installer, which would ask for an administrator.
        "win32": {"unpacked": 180, "files": [file(f"{GS}/gs10081w64.exe", "gs10081w64.exe"), file(f"{QPDF}-msvc64.zip", "qpdf-12.4.3-msvc64.zip"), file(f"{SEVEN}-x64.msi", "7z2606-x64.msi")]},
        "linux": {"unpacked": 185, "files": [file(f"{GS}/gs_10.08.1_amd64_snap.tgz", "gs_10.08.1_amd64_snap.tgz"), file(f"{QPDF}-bin-linux-x86_64.zip", "qpdf-12.4.3-bin-linux-x86_64.zip"), file(f"{SEVEN}-linux-x64.tar.xz", "7z2606-linux-x64.tar.xz")]},
    },
    "word": {
        "name": "Python, PyMuPDF, pdf2docx, openpyxl", "version": "1.28.2-0.5.13", "licence": "PSF-2.0, AGPL-3.0, MIT, Apache-2.0, BSD-3-Clause", "home": "https://github.com/ArtifexSoftware/pdf2docx",
        "win32": {"unpacked": 380, "files": [file(f"{PY}-pc-windows-msvc-install_only_stripped.tar.gz", "cpython-3.13.18%2B20261215-x86_64-pc-windows-msvc-install_only_stripped.tar.gz"), *wheels("wh-win")]},
        "linux": {"unpacked": 480, "files": [file(f"{PY}-unknown-linux-gnu-install_only_stripped.tar.gz", "py-linux.tar.gz"), *wheels("wh-linux")]},
    },
    "docs": {
        "name": "pandoc", "version": "3.15", "licence": "GPL-2.0-or-later", "home": "https://pandoc.org",
        "win32": {"unpacked": 230, "files": [file(f"{GH}/jgm/pandoc/releases/download/3.15/pandoc-3.15-windows-x86_64.zip", "pandoc-3.15-windows-x86_64.zip")]},
        "linux": {"unpacked": 160, "files": [file(f"{GH}/jgm/pandoc/releases/download/3.15/pandoc-3.15-linux-amd64.tar.gz", "pandoc-linux.tar.gz")]},
    },
    "books": {
        "name": "calibre", "version": "9.21.0", "licence": "GPL-3.0", "home": "https://calibre-ebook.com",
        "win32": {"unpacked": 945, "files": [file(f"{GH}/kovidgoyal/calibre/releases/download/v9.21.0/calibre-64bit-9.21.0.msi", "calibre-64bit-9.21.0.msi")]},
        "linux": {"unpacked": 900, "files": [file(f"{GH}/kovidgoyal/calibre/releases/download/v9.21.0/calibre-9.21.0-x86_64.txz", "calibre-linux.txz")]},
    },
    "media": {
        "name": "FFmpeg", "version": "9.1-7", "licence": "GPL-3.0-or-later", "home": "https://ffmpeg.org",
        "win32": {"unpacked": 260, "files": [file(f"{FF}-win64-gpl-shared-9.1.zip", "ff-win.zip")]},
        "linux": {"unpacked": 210, "files": [file(f"{FF}-linux64-gpl-shared-9.1.tar.xz", "ff-linux.tar.xz")]},
    },
}
out = Path(__file__).with_name("packs.json")
out.write_text(json.dumps(PACKS, indent="\t") + "\n", encoding="utf8")
for k, p in PACKS.items():
    print(k, *(f"{s}: {sum(f['size'] for f in p[s]['files']) / 1048576:.0f} MB" for s in ("win32", "linux")))
