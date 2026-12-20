# Engine packs (stage 3): sizes, licences, sources

Checked in the official releases on 2026-12-20. Nothing here is built yet: the roadmap asks for the owner's OK first.

| Pack | Opens | Windows download | Linux download | Licence | Source |
|---|---|---|---|---|---|
| none (the app's own Chromium) | html-to-pdf, url-to-pdf, url-to-image | 0 | 0 | — | built in |
| none (the app's own Tesseract) | ocr-pdf-server | 0 | 0 | Apache-2.0 | built in; the 20-page cap goes |
| Office: LibreOffice 26.8.3 | word, excel, powerpoint, any file → PDF | 358 MB | 211 MB | MPL-2.0 | documentfoundation.org |
| PDF: Ghostscript 10.08.1 + qpdf 12.4.3 | strong compression, repair, PDF/A | 88 MB | 55 MB (snap build: to be checked) | AGPL-3.0, Apache-2.0 | GitHub: ArtifexSoftware, qpdf |
| PDF to Word and Excel: Python 3.13 + PyMuPDF, pdf2docx, OpenCV, openpyxl | pdf-to-word, pdf-to-excel | about 146 MB | about the same (not measured) | AGPL-3.0, MIT, BSD, PSF | GitHub: astral-sh; pypi.org |
| Documents: pandoc 3.15 | document-convert, latex-to-word, word-to-latex | 44 MB | 37 MB | GPL-2.0 or later | GitHub: jgm |
| Books: calibre 9.21.0 | ebook-convert, epub-to-pdf, pdf-to-epub, mobi-to-epub | 252 MB | 238 MB | GPL-3.0 | GitHub: kovidgoyal |
| Media: FFmpeg 9.1 (GPL build, needed for x264) | media-convert | 87 MB | 52 MB | GPL | GitHub: BtbN |

Rules for all of them: downloaded only when asked, size shown first, SHA-256 checked, a delete button; a copy already installed on the computer (LibreOffice, calibre, FFmpeg, pandoc) is used instead of a download. Every licence allows use with this AGPL-3.0 app, which starts them as separate programs.

Open point: the FFmpeg builds are replaced daily at their source, so a fixed version would need a copy in our own GitHub Release (with the matching source code, as the GPL asks).
