"""Puts lam-alef the right way round in text read from a PDF."""


def fix_lam_alef(raw: dict) -> bool:
    """Corrects a page's "rawdict" in place; True if it had swapped letters.

    PDFs draw "لا" as one glyph, and MuPDF often returns its two letters swapped: "سلام" reads as
    "سالم", a real name, so spelling can't tell them apart. Width can: the glyph's width all goes to
    the lam, so a swapped alef is an alef of no width before its lam."""
    lines = [
        [c for span in line["spans"] for c in span["chars"]] for block in raw["blocks"] for line in block.get("lines", ())
    ]

    def narrow_alef(c) -> bool:
        return c["c"] in "اأإآ" and c["bbox"][2] - c["bbox"][0] < 0.1

    # In a PDF that gives the right order, every such alef comes after its lam instead.
    if not any(narrow_alef(c) and (i == 0 or chars[i - 1]["c"] != "ل") for chars in lines for i, c in enumerate(chars)):
        return False
    for chars in lines:
        for a, b in zip(chars, chars[1:]):
            # Only the letters change places: the boxes stay in the order the callers expect.
            if narrow_alef(a) and b["c"] == "ل":
                a["c"], b["c"] = b["c"], a["c"]
    return True
