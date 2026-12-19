"""Run as its own process so a slow or stuck conversion can be killed: pdf_to_docx.py in.pdf out.docx"""

import logging
import sys

import pymupdf
from lam_alef import fix_lam_alef  # next to this script
from pdf2docx import Converter

logging.disable(logging.CRITICAL)  # pdf2docx logs page text at INFO

get_text = pymupdf.Page.get_text


def width(char) -> float:
    return char["bbox"][2] - char["bbox"][0]


def widen_lam_alef(raw: dict) -> None:
    """The one glyph of "لا" gives all its width to one of the two letters, and pdf2docx drops a
    letter of no width from a table cell: give it a hair's width (pdf2docx rounds boxes to 0.1).
    Only here: in vowelled text MuPDF repeats letters with no width, better dropped."""
    for block in raw["blocks"]:
        for line in block.get("lines", ()):
            chars = [c for span in line["spans"] for c in span["chars"]]
            for lam, alef in zip(chars, chars[1:]):
                if lam["c"] != "ل" or alef["c"] not in "اأإآ":
                    continue
                thin, wide = sorted((lam, alef), key=width)
                if width(thin) < 0.1 <= width(wide):
                    x0, y0, x1, y1 = thin["bbox"]
                    thin["bbox"] = (x0 - 0.1, y0, x1 + 0.1, y1)


def get_fixed_text(page, option="text", *args, **kwargs):
    out = get_text(page, option, *args, **kwargs)
    if option == "rawdict":
        fix_lam_alef(out)
        widen_lam_alef(out)  # after it: it knows a swapped alef by its missing width
    return out


pymupdf.Page.get_text = get_fixed_text  # pdf2docx reads the page through this and has no hook of its own

src, dst = sys.argv[1], sys.argv[2]
cv = Converter(src)
try:
    cv.convert(dst, multi_processing=False)
finally:
    cv.close()
