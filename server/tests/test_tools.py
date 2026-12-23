"""Every server tool against real fixtures. Runs inside the API container next to Gotenberg:

    docker build --target test -t office-lab-api:test server
    docker run --rm --network office-lab_internal office-lab-api:test        (stack up first)
"""

import io
import json
import re
import shutil
import subprocess
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

fitz = pytest.importorskip("pymupdf")  # in the container (pdf2docx brings it)

from app import main
from app.config import settings

pytestmark = pytest.mark.tools
FIX = Path(__file__).parent / "fixtures"
SECRETS = ("root:x:0:0", "/usr/sbin/nologin", '"tools"', "ami-id", "maxMB")

@pytest.fixture(scope="module")
def client():
    if not shutil.which("pandoc"):
        pytest.skip("converters not installed (run inside the API container)")
    settings.rate_limit = "10000/minute"
    settings.daily_jobs = 0  # every tool test comes from the same address
    with TestClient(main.app) as c:
        yield c

def convert(c, tool, fixture=None, options=None, url=None, assets=(), expect=200):
    """`fixture` is a file name in fixtures/ or a (name, bytes) pair."""
    files = []
    if isinstance(fixture, tuple):
        files = [("file", fixture)]
    elif fixture:
        files = [("file", (fixture, (FIX / fixture).read_bytes()))]
    files += [("assets", a) for a in assets]
    data = {"options": json.dumps(options or {})}
    if url:
        data["url"] = url
    r = c.post(f"/api/convert/{tool}", files=files or None, data=data)
    assert r.status_code == expect, (tool, r.status_code, r.text[:300])
    return r

def pdf_text(data: bytes) -> str:
    with fitz.open(stream=data, filetype="pdf") as d:
        return "".join(p.get_text() for p in d)

def docx_xml(data: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        return z.read("word/document.xml").decode("utf-8")

def no_secrets(text: str):
    for s in SECRETS:
        assert s not in text, f"leaked {s!r}"

def test_capabilities_list_every_tool(client):
    assert sorted(client.get("/api/capabilities").json()["tools"]) == sorted(main.TOOLS)

# ---- Office / HTML → PDF (Gotenberg) --------------------------------------------------------

def test_word_to_pdf_keeps_arabic(client):
    r = convert(client, "word-to-pdf", "report.docx")
    assert r.content.startswith(b"%PDF")
    text = pdf_text(r.content)
    assert "تقرير الصيانة الشهري" in text and "مكيف" in text
    assert "report.pdf" in r.headers["content-disposition"]

def test_excel_to_pdf_calculates_formulas(client):
    text = pdf_text(convert(client, "excel-to-pdf", "sales.xlsx", {"one_page": True}).content)
    assert "فبراير" in text and "7350" in text

def test_powerpoint_to_pdf_one_page_per_slide(client):
    data = convert(client, "powerpoint-to-pdf", "slides.pptx").content
    with fitz.open(stream=data, filetype="pdf") as d:
        assert d.page_count == 2
    assert "تقرير الصيانة الشهري" in pdf_text(data)

def test_convert_anything_to_pdf(client):
    txt = "تقرير الصيانة الشهري" + chr(10) + "Office Lab" + chr(10)
    txt = txt.encode("utf-8")
    assert "تقرير الصيانة الشهري" in pdf_text(convert(client, "convert-to-pdf", ("notes.txt", txt)).content)
    assert "Office Lab" in pdf_text(convert(client, "convert-to-pdf", "slides.pptx").content)
    assert convert(client, "convert-to-pdf", ("x.exe", b"MZ"), expect=415).json() == {"code": "wrong-type"}


def test_pdf_to_excel_tables(client):
    from openpyxl import load_workbook

    table_pdf = convert(client, "excel-to-pdf", "sales.xlsx").content
    wb = load_workbook(io.BytesIO(convert(client, "pdf-to-excel", ("sales.pdf", table_pdf)).content))
    cells = [c.value for ws in wb for row in ws.iter_rows() for c in row]
    assert "فبراير" in cells and 2750 in cells
    assert "الإجمالي" in cells  # the lam-alef + hamza ligature comes back in the right order
    assert [c.value for c in wb.worksheets[0][1]] == ["الشهر", "المبلغ"]  # Arabic table: first column on the right
    assert wb.worksheets[0].sheet_view.rightToLeft
    assert convert(client, "pdf-to-excel", "text.pdf", expect=422).json() == {"code": "nothing"}


def test_pdf_to_excel_keeps_long_edge_cells(client):
    """No ruled lines: a cell longer than the rest of its edge column must keep all its words."""
    from openpyxl import Workbook, load_workbook

    tables = [
        [["الصنف", "الكمية", "السعر", "الإجمالي"], ["مضخة", 2, 150, 300], ["محبس", 10, 25, 250],
         ["خرطوم حريق مطاطي طويل", 4, 90, 360]],
        [["Code", "Qty", "Price", "Note"], ["A1", 2, 150, "ok"], ["B2", 10, 25, "ok"],
         ["C3", 4, 90, "check again next month"]],
    ]  # fmt: skip
    for rows in tables:
        wb, src = Workbook(), io.BytesIO()
        for row in rows:
            wb.active.append(row)
        for col, width in zip("ABCD", (26, 12, 12, 26)):
            wb.active.column_dimensions[col].width = width
        wb.save(src)
        pdf = convert(client, "excel-to-pdf", ("t.xlsx", src.getvalue())).content
        back = load_workbook(io.BytesIO(convert(client, "pdf-to-excel", ("t.pdf", pdf)).content))
        cells = [c.value for ws in back for r in ws.iter_rows() for c in r]
        assert next(v for v in rows[3] if isinstance(v, str) and " " in v) in cells, cells


def sheet_to_pdf_to_rows(client, rows, widths, rtl):
    from openpyxl import Workbook, load_workbook

    wb, src = Workbook(), io.BytesIO()
    for row in rows:
        wb.active.append(row)
    for col, width in zip("ABCD", widths):
        wb.active.column_dimensions[col].width = width
    wb.active.sheet_view.rightToLeft = rtl
    wb.save(src)
    pdf = convert(client, "excel-to-pdf", ("t.xlsx", src.getvalue())).content
    back = load_workbook(io.BytesIO(convert(client, "pdf-to-excel", ("t.pdf", pdf)).content))
    return [[c.value for c in r] for ws in back for r in ws.iter_rows()]


def test_pdf_to_excel_long_text_stays_out_of_the_next_column(client):
    """The usual Arabic sheet, names on the right: a long name must not spill into the quantity."""
    rows = [["الصنف", "الكمية", "السعر"], ["مضخة", 2, 150], ["خرطوم حريق مطاطي", 4, 90],
            ["خرطوم حريق قماش طويل", 6, 80], ["محبس", 10, 25], ["طفاية بودرة 6 كجم", 3, 120]]  # fmt: skip
    assert sheet_to_pdf_to_rows(client, rows, (26, 12, 12), True) == rows


def test_pdf_to_excel_lam_alef_is_not_swapped(client):
    """"سلام" must not come back as "سالم", which is another name, nor the other way round."""
    rows = [["الاسم", "الصنف"], ["سلام", "ثلاجة"], ["سالم", "الإجمالي"], ["علاء", "الأسلاك"], ["خالد", "الآلات"],
            ["خلال", "الخلاصة"], ["هلال", "لآلئ"], ["جلالة", "حلالا"], ["صلاح الدين", "لا يوجد"]]  # fmt: skip
    assert sheet_to_pdf_to_rows(client, rows, (20, 20), True) == rows


def test_pdf_to_excel_keeps_tight_columns_apart(client):
    """Columns almost touching look like one text; they must not be joined."""
    numbers = [["Year", "Sales", "Cost"], [2021, 123456, 987654], [2022, 223456, 887654], [2023, 1500, 2750]]
    back = sheet_to_pdf_to_rows(client, numbers, (5.5, 7, 7), False)
    assert [r for r in back if 2021 in r or 2022 in r or 2023 in r] == numbers[1:]
    names = [["الفرع", "العائلة", "المدينة"], ["محمد", "عبدالله", "القاهرة"], ["علي", "حسن", "الرياض"],
             ["محمود", "ابراهيم", "جدة"], ["عمر", "صالح", "الجيزة"]]  # fmt: skip
    assert sheet_to_pdf_to_rows(client, names, (6, 7, 8), True) == names


def test_pdf_to_excel_leaves_text_beside_the_table(tmp_path):
    """Only words that continue an edge cell join it, not separate text further out on the same line."""
    import subprocess
    import sys

    import pymupdf
    from openpyxl import load_workbook

    doc = pymupdf.open()
    page = doc.new_page()
    for i, row in enumerate([("Item", "Qty"), ("Pump", "2"), ("Valve", "10"), ("Hose", "4"), ("Tank", "7")]):
        for x, text in zip((200, 300), row):
            page.insert_text((x, 100 + 15 * i), text, fontsize=11)
    page.insert_text((60, 130), "aside", fontsize=11)
    doc.save(tmp_path / "t.pdf")
    script = Path(main.__file__).parent / "scripts" / "pdf_to_xlsx.py"
    subprocess.run([sys.executable, str(script), str(tmp_path / "t.pdf"), str(tmp_path / "t.xlsx")], check=True)
    cells = [c.value for ws in load_workbook(tmp_path / "t.xlsx") for r in ws.iter_rows() for c in r]
    assert "Valve" in cells and 10 in cells, cells
    assert not any("aside" in str(v) and v != "aside" for v in cells), cells


def test_pdf_to_word_lam_alef_is_not_swapped(client):
    from openpyxl import Workbook

    words = ["سلام", "سالم", "علاء", "ثلاجة", "الأسلاك", "الإجمالي", "الآلات", "خلال", "الاسم"]
    wb, src = Workbook(), io.BytesIO()
    for word in words:
        wb.active.append([word])
    wb.active.column_dimensions["A"].width = 20
    wb.save(src)
    pdf = convert(client, "excel-to-pdf", ("t.xlsx", src.getvalue())).content
    xml = docx_xml(convert(client, "pdf-to-word", ("t.pdf", pdf)).content)
    text = re.sub(r"<[^>]+>", "", re.sub(r"</w:p>|<w:br/>|<w:tab/>", " ", xml)).split()
    assert [w for w in text if re.search("[؀-ۿ]", w)] == words


def test_pdf_to_word_keeps_the_text_of_a_turned_page(client):
    """Page 2 of this file is turned for the reader; its text used to be cut away, with no word about it."""
    src = Path(__file__).parents[2] / "web/tests/fixtures/pdf/text3.pdf"
    if not src.exists():
        pytest.skip("the web fixtures are not in this container")
    xml = docx_xml(convert(client, "pdf-to-word", ("turned.pdf", src.read_bytes())).content)
    text = re.sub(r"<[^>]+>", " ", xml)
    for word in ("fox", "Invoice", "1500", "Cairo"):
        assert word in text


def test_pdf_to_word_keeps_every_letter_in_ruled_cells(client):
    from openpyxl import Workbook
    from openpyxl.styles import Border, Side

    words = ["الاسم", "الأول", "الإدارة", "الآن", "سلامة", "بلا", "لله", "office"]
    wb, src = Workbook(), io.BytesIO()
    thin = Side(style="thin")
    for i, word in enumerate(words, 1):
        for col, v in enumerate((word, i), 1):
            wb.active.cell(i, col, v).border = Border(left=thin, right=thin, top=thin, bottom=thin)
    wb.save(src)
    pdf = convert(client, "excel-to-pdf", ("t.xlsx", src.getvalue())).content
    xml = docx_xml(convert(client, "pdf-to-word", ("t.pdf", pdf)).content)
    cells = [re.sub(r"<[^>]+>", "", c) for c in re.findall(r"<w:tc>.*?</w:tc>", xml, re.S)]
    assert cells == [v for i, word in enumerate(words, 1) for v in (word, str(i))]


def test_pdf_to_excel_never_writes_formulas(tmp_path, monkeypatch):
    """Text that looks like a formula in a PDF must land in Excel as plain text."""
    import importlib.util

    from openpyxl import Workbook, load_workbook

    monkeypatch.syspath_prepend(Path(main.__file__).parent / "scripts")
    spec = importlib.util.spec_from_file_location("pdf_to_xlsx", Path(main.__file__).parent / "scripts" / "pdf_to_xlsx.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    wb = Workbook()
    for i, text in enumerate(['=HYPERLINK("http://x","click")', "=1+1", "+cmd|' /C calc'!A0", "@SUM(1)"], start=1):
        mod.put(wb.active, i, 1, mod.value(text))
    wb.save(tmp_path / "f.xlsx")
    back = load_workbook(tmp_path / "f.xlsx").active
    assert [c.data_type for c in back["A"]] == ["s"] * 4
    assert back["A1"].value.startswith("=HYPERLINK")


def test_word_to_pdfa(client):
    assert b"pdfaid" in convert(client, "word-to-pdf", "report.docx", {"pdfa": True}).content

def test_html_to_pdf_with_assets(client):
    html = b'<!doctype html><link rel="stylesheet" href="style.css"><h1>Hello</h1>'
    css = b'h1::after{content:" ASSET-OK"}'
    r = convert(client, "html-to-pdf", ("index.html", html), assets=[("style.css", css)])
    assert "ASSET-OK" in pdf_text(r.content)
    assert "تقرير الصيانة الشهري" in pdf_text(convert(client, "html-to-pdf", "page.html").content)

def test_html_cannot_reach_internal_services_or_files(client):
    r = convert(client, "html-to-pdf", "hostile.html")
    no_secrets(pdf_text(r.content))

def test_html_cannot_list_other_jobs(client):
    """Gotenberg keeps each request to its own folder: no listing of /tmp or sibling jobs."""
    html = ('<!doctype html><h1>probe</h1><iframe src="../"></iframe><iframe src="../../"></iframe>'
            '<iframe src="file:///tmp/"></iframe><object data="../../"></object>').encode()
    text = pdf_text(convert(client, "html-to-pdf", ("index.html", html)).content)
    assert "probe" in text and "Index of" not in text


def test_url_to_pdf_and_image(client):
    assert "documentation examples" in pdf_text(convert(client, "url-to-pdf", url="https://example.com").content)
    png = convert(client, "url-to-image", url="https://example.com", options={"device": "phone"}).content
    assert png.startswith(b"\x89PNG")

@pytest.mark.parametrize("url", ["http://api:8000/api/capabilities", "http://127.0.0.1:3000/health",
                                 "http://localtest.me:8000/api/capabilities", "http://gotenberg:3000/health"])
def test_url_tools_refuse_internal_addresses(client, url):
    r = client.post("/api/convert/url-to-pdf", data={"url": url})
    assert r.status_code != 200
    if r.headers.get("content-type", "").startswith("application/pdf"):
        no_secrets(pdf_text(r.content))

def test_pdf_to_pdfa(client):
    assert b"pdfaid" in convert(client, "pdf-to-pdfa", "text.pdf", {"level": "PDF/A-2b"}).content

# ---- PDF (Ghostscript, qpdf, OCRmyPDF, pdf2docx) --------------------------------------------

def test_strong_compress_levels(client):
    original = (FIX / "photo.pdf").stat().st_size
    small = convert(client, "compress-pdf-strong", "photo.pdf", {"level": "screen"})
    assert len(small.content) < original * 0.5
    assert "x-office-lab-note" not in small.headers

def test_strong_compress_target_size(client):
    r = convert(client, "compress-pdf-strong", "photo.pdf", {"mode": "target", "target_mb": 0.15})
    assert len(r.content) <= 0.15 * 1024 * 1024 or r.headers.get("x-office-lab-note") == "target-missed"
    r = convert(client, "compress-pdf-strong", "photo.pdf", {"mode": "target", "target_mb": 0.0501})
    assert r.headers.get("x-office-lab-note") in ("target-missed", None)

def test_compress_never_returns_bigger(client):
    r = convert(client, "compress-pdf-strong", "text.pdf", {"level": "printer"})
    assert len(r.content) <= (FIX / "text.pdf").stat().st_size

def test_repair(client):
    data = convert(client, "repair-pdf", "damaged.pdf").content
    with fitz.open(stream=data, filetype="pdf") as d:
        assert d.page_count == 2 and not d.is_repaired

def test_password_protected_pdf(client):
    for tool in ("pdf-to-word", "compress-pdf-strong", "ocr-pdf-server"):
        assert convert(client, tool, "locked.pdf", expect=422).json() == {"code": "password"}

def test_pdf_to_word(client):
    xml = docx_xml(convert(client, "pdf-to-word", "text.pdf").content)
    assert "Office Lab test page 1" in xml and "lazy dog" in xml

def poppler_text(data: bytes) -> str:
    """PyMuPDF returns OCR'd Arabic in drawing order; poppler (like PDF viewers) gives reading order."""
    return subprocess.run(["pdftotext", "-", "-"], input=data, capture_output=True, check=True).stdout.decode("utf-8")

def test_ocr_pdf_arabic(client):
    text = poppler_text(convert(client, "ocr-pdf-server", "scan.pdf", {"lang": "ara"}).content)
    words = "تمت صيانة وحدات التكييف في المبنى الإداري".split()
    found = sum(w in text for w in words)
    assert found >= len(words) - 1, text

# ---- Ebooks (calibre) and documents (pandoc) ------------------------------------------------

@pytest.fixture(scope="module")
def epub(client):
    r = convert(client, "document-convert", "notes.md", {"to": "epub"})
    assert r.content.startswith(b"PK")
    return r.content

def test_ebook_chain(client, epub):
    azw3 = convert(client, "ebook-convert", ("notes.epub", epub), {"to": "azw3"}).content
    assert b"BOOKMOBI" in azw3[:100]
    back = convert(client, "mobi-to-epub", ("notes.azw3", azw3)).content
    assert back.startswith(b"PK")
    pdf = convert(client, "epub-to-pdf", ("notes.epub", epub)).content
    assert "تقرير الصيانة الشهري" in poppler_text(pdf)

def with_encryption(epub: bytes, algorithm: str, name: str) -> bytes:
    """The same book, with one file listed in META-INF/encryption.xml."""
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(epub)) as src, zipfile.ZipFile(out, "w") as dst:
        for item in src.infolist():
            dst.writestr(item, src.read(item))
        if name not in src.namelist():
            dst.writestr(name, b"x" * 2000)
        dst.writestr("META-INF/encryption.xml", f"""<?xml version="1.0"?>
<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">
<enc:EncryptedData><enc:EncryptionMethod Algorithm="{algorithm}"/>
<enc:CipherData><enc:CipherReference URI="{name}"/></enc:CipherData></enc:EncryptedData></encryption>""")
    return out.getvalue()


def test_epub_with_scrambled_fonts_converts(client, epub):
    """Publishers scramble embedded fonts in a public, standard way: that is no copy protection."""
    book = with_encryption(epub, "http://www.idpf.org/2008/embedding", "EPUB/fonts/a.ttf")
    assert convert(client, "epub-to-pdf", ("book.epub", book)).content.startswith(b"%PDF")


def test_protected_epub_is_refused(client, epub):
    book = with_encryption(epub, "http://www.w3.org/2001/04/xmlenc#aes256-cbc", "EPUB/text/ch001.xhtml")
    assert convert(client, "epub-to-pdf", ("book.epub", book), expect=422).json() == {"code": "drm"}


def test_pdf_to_epub(client):
    assert convert(client, "pdf-to-epub", "text.pdf").content.startswith(b"PK")

def test_ebook_cannot_read_server_files(client):
    for to in ("txt", "docx", "fb2"):
        data = convert(client, "ebook-convert", "hostile.epub", {"to": to}).content
        text = data.decode("utf-8", "ignore") if to in ("txt", "fb2") else ""
        if to == "docx":
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                text = "".join(z.read(n).decode("utf-8", "ignore") for n in z.namelist())
        assert "after" in text  # the book itself converted
        no_secrets(text)

def test_markdown_to_word_is_rtl(client):
    xml = docx_xml(convert(client, "document-convert", "notes.md", {"to": "docx"}).content)
    assert "تقرير الصيانة الشهري" in xml and "w:bidi" in xml

def test_latex_word_both_ways(client):
    assert "Intro" in docx_xml(convert(client, "latex-to-word", "paper.tex").content)
    tex = convert(client, "word-to-latex", "report.docx").content.decode("utf-8")
    assert "\\begin{document}" in tex and "تقرير الصيانة الشهري" in " ".join(tex.split())

def test_pandoc_cannot_read_server_files(client):
    for tool, fixture, opts in (("latex-to-word", "hostile.tex", {}), ("document-convert", "hostile.md", {"to": "html"}),
                                ("document-convert", "hostile.md", {"to": "docx"})):
        r = client.post(f"/api/convert/{tool}", files={"file": (fixture, (FIX / fixture).read_bytes())},
                        data={"options": json.dumps(opts)})
        if r.status_code == 200:
            body = r.content
            if body.startswith(b"PK"):
                with zipfile.ZipFile(io.BytesIO(body)) as z:
                    body = b"".join(z.read(n) for n in z.namelist())
            no_secrets(body.decode("utf-8", "ignore"))

def test_same_format_is_refused(client, epub):
    assert convert(client, "ebook-convert", ("a.epub", epub), {"to": "epub"}, expect=422).json() == {"code": "bad-options"}

def test_media_avi_to_mp4_and_voice_to_mp3(client):
    mp4 = convert(client, "media-convert", "clip.avi", {"to": "mp4", "height": 120}).content
    assert mp4[4:8] == b"ftyp"
    mp3 = convert(client, "media-convert", "voice.ogg", {"to": "mp3"}).content
    assert mp3[:3] == b"ID3" or mp3[0] == 0xFF
    assert convert(client, "media-convert", "voice.ogg", {"to": "mp4"}, expect=422).json() == {"code": "bad-options"}

def test_media_playlist_cannot_read_server_files(client):
    playlist = b"#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\nfile:///etc/passwd\n#EXT-X-ENDLIST\n"
    r = client.post("/api/convert/media-convert", files={"file": ("x.mp4", playlist)}, data={"options": json.dumps({"to": "mp3"})})
    assert r.status_code != 200
    no_secrets(r.text)
