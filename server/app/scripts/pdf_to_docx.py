"""Run as its own process so a slow or stuck conversion can be killed: pdf_to_docx.py in.pdf out.docx"""

import logging
import sys

import pymupdf
from lam_alef import fix_lam_alef  # next to this script
from pdf2docx import Converter

logging.disable(logging.CRITICAL)  # pdf2docx logs page text at INFO

get_text = pymupdf.Page.get_text


def get_fixed_text(page, option="text", *args, **kwargs):
    out = get_text(page, option, *args, **kwargs)
    if option == "rawdict":
        fix_lam_alef(out)
    return out


pymupdf.Page.get_text = get_fixed_text  # pdf2docx reads the page through this and has no hook of its own

src, dst = sys.argv[1], sys.argv[2]
cv = Converter(src)
try:
    cv.convert(dst, multi_processing=False)
finally:
    cv.close()
