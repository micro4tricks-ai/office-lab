# Engine packs (stage 3)

Built on 2026-12-20 after the owner's OK. Versions, addresses, sizes and checksums: `apps/desktop/packs.json`, written by `apps/desktop/make-packs.py`. Code: `packs.mjs` (find, download, unpack, delete), `engines.mjs` and `office.mjs` (the tools' commands).

| Pack | Tools | Windows download / on disk | Linux download | Licence |
|---|---|---|---|---|
| none (the app's own Chromium) | html-to-pdf, url-to-pdf, url-to-image | 0 | 0 | |
| none (the app's own Tesseract) | ocr-pdf-server | 0 | 0 | Apache-2.0 |
| LibreOffice 26.8.3 | word, excel, powerpoint, any file to PDF | 359 MB / 1.5 GB | 211 MB | MPL-2.0 |
| Ghostscript 10.08.1 + qpdf 12.4.3 | strong compression, repair, PDF/A | 91 MB / 126 MB | 58 MB | AGPL-3.0, Apache-2.0 |
| Python 3.13 + PyMuPDF, pdf2docx, openpyxl | pdf-to-word, pdf-to-excel | 105 MB / 342 MB | 143 MB | PSF-2.0, AGPL-3.0, MIT, BSD |
| pandoc 3.15 | document-convert, latex-to-word, word-to-latex | 44 MB / 240 MB | 37 MB | GPL-2.0-or-later |
| calibre 9.21.0 | ebook-convert, epub-to-pdf, pdf-to-epub, mobi-to-epub | 283 MB / 943 MB | 238 MB | GPL-3.0 |
| FFmpeg 9.1 (GPL build, for x264) | media-convert | 88 MB / 226 MB | 52 MB | GPL-3.0-or-later |

- Asked for, never automatic: size first, SHA-256 checked before unpacking, a broken-off download goes on, a delete button. No administrator is needed (Windows' "administrative install" only unpacks files).
- A LibreOffice (7+), calibre (6+), pandoc (3+), FFmpeg (with x264, VP9, Opus, MP3), Ghostscript with qpdf that is already there is used instead. Snap programs are not: they cannot read our files. The Python pack is always ours, its versions matter.
- Linux: calibre needs the system libraries libopengl0, libegl1 and libxcb-cursor0; the .deb brings them, AppImage users install them themselves (`sudo apt install libopengl0 libegl1 libxcb-cursor0`).
- FFmpeg's daily builds disappear, but their month-end builds are kept for two years: renew the version before 2028.
- PDF/A files from both engines pass veraPDF 2b (and Ghostscript's 1b).
- Test: `ENGINES=1 OFFICE_LAB_ONLY_PACKS=1 OFFICE_LAB_ENGINES=<folder> npx playwright test -c playwright.apps.config.ts engines`; on Linux by a commit that says [engines].
