"""Tables in a PDF → an Excel workbook (one sheet per table). Run as its own process:

    pdf_to_xlsx.py in.pdf out.xlsx      exit 3 = no table found
"""

import re
import sys

import pymupdf
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font

NUMBER = re.compile(r"^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$|^-?\d+(?:\.\d+)?$")
ARABIC = re.compile(r"[؀-ۿ]")
DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩٫٬", "0123456789.,")


def value(text: str | None):
    """Numbers become numbers (so sums work) — except ones with a leading zero (phones, codes)."""
    t = " ".join((text or "").split())
    plain = t.translate(DIGITS)
    if NUMBER.match(plain) and not (len(plain) > 1 and plain.startswith("0") and not plain.startswith("0.")):
        n = float(plain.replace(",", ""))
        return int(n) if n.is_integer() and "." not in plain else n
    return t


# A fallback for what read_words() can't tell: lam-alef with a hamza comes out of some PDFs as "اإل" (alef, hamza-alef, lam) instead of "الإ".
LIGATURE = re.compile(r"ا([إأآ])ل")


def read_words(page) -> list:
    """The page's words, with lam-alef the right way round.

    PDFs draw "لا" as one glyph, and MuPDF often returns its two letters swapped: "سلام" reads as
    "سالم", a real name, so spelling can't tell them apart. Width can: the glyph's width all goes to
    the lam, so a swapped alef is an alef of no width before its lam."""
    tp = page.get_textpage(flags=pymupdf.TEXTFLAGS_WORDS)
    lines = {}
    for block in tp.extractRAWDICT()["blocks"]:
        for n, line in enumerate(block.get("lines", ())):
            lines[block["number"], n] = [
                (c["c"], c["bbox"][2] - c["bbox"][0]) for span in line["spans"] for c in span["chars"] if not c["c"].isspace()
            ]

    def narrow_alef(chars, i):
        return chars[i][0] in "اأإآ" and chars[i][1] < 0.1

    # In a PDF that gives the right order, every such alef comes after its lam instead.
    swapped = any(
        narrow_alef(chars, i) and (i == 0 or chars[i - 1][0] != "ل") for chars in lines.values() for i in range(len(chars))
    )
    words = page.get_text("words", textpage=tp)
    if not swapped:
        return words
    fixed, used = [], {}
    for w in words:
        chars, at = lines.get((w[5], w[6]), []), used.get((w[5], w[6]), 0)
        part = chars[at : at + len(w[4])]
        used[w[5], w[6]] = at + len(w[4])
        if "".join(c for c, _ in part) == w[4]:
            text = [c for c, _ in part]
            for i in range(len(part) - 1):
                if narrow_alef(part, i) and part[i + 1][0] == "ل":
                    text[i], text[i + 1] = text[i + 1], text[i]
            w = (*w[:4], "".join(text), *w[5:])
        fixed.append(w)
    return fixed


ALIGNED = 2  # points: cells of one column line up to within this


def is_number(word) -> bool:
    return not isinstance(value(word[4]), str)


def inside(words, bbox) -> list:
    """Words whose centre is in the cell."""
    if bbox is None:
        return []
    x0, y0, x1, y1 = bbox
    return [w for w in words if x0 <= (w[0] + w[2]) / 2 <= x1 and y0 <= (w[1] + w[3]) / 2 <= y1]


def cell_text(words) -> str:
    """A cell's words in reading order (right to left for Arabic lines)."""
    lines: dict[tuple[int, int], list] = {}
    for w in words:
        lines.setdefault((w[5], w[6]), []).append(w)
    out = []
    for key in sorted(lines, key=lambda k: min(w[1] for w in lines[k])):
        ws = lines[key]
        rtl = any(ARABIC.search(w[4]) for w in ws)
        ws.sort(key=lambda w: -w[0] if rtl else w[0])
        out.append(" ".join(w[4] for w in ws))
    return LIGATURE.sub(r"ال\1", " ".join(out)).strip()


def widen(words, cells) -> list:
    """The row's cells, with the first and last stretched over words that run on past the table's edge.

    Without ruled lines the edge is guessed from where most rows end, so a longer cell sticks out
    and its outer words would be lost. Only words a normal space away count as part of the cell."""
    cells = list(cells)
    for i, side in ((0, "left"), (-1, "right")):
        if cells[i] is None:
            continue
        x0, y0, x1, y1 = cells[i]
        line = [w for w in words if y0 <= (w[1] + w[3]) / 2 <= y1]
        # From the edge outwards; each word that joins moves the edge for the next one.
        for w in sorted(line, key=lambda w: -w[2] if side == "left" else w[0]):
            space = (w[3] - w[1]) / 2
            if side == "left" and w[0] < x0 <= w[2] + space:
                x0 = w[0]
            elif side == "right" and w[2] > x1 >= w[0] - space:
                x1 = w[2]
        cells[i] = (x0, y0, x1, y1)
    return cells


def column_edge(cells) -> list[tuple[int, float]]:
    """Where a column's cells line up: [(0, x)] on the left, [(2, x)] on the right, or both.

    Takes the position most cells share (at least two); empty if they share none."""
    found = []
    for side, outer in ((0, min), (2, max)):
        xs = [outer(w[side] for w in ws) for ws in cells if ws]
        best = max(xs, key=lambda x: sum(abs(x - o) <= ALIGNED for o in xs), default=None)
        count = sum(abs(best - o) <= ALIGNED for o in xs) if xs else 0
        if count >= 2:
            found.append((count, side, best))
    most = max((count for count, _, _ in found), default=0)
    return [(side, x) for count, side, x in found if count == most]


def rejoin(grid) -> None:
    """Puts back words of a long cell that ran over a guessed border into the next column.

    Words a normal space apart are one text and stay in one cell, except that a word standing on
    the edge its own column lines up on starts that column's cell. Text with no such word is left
    where it was: without that evidence, joining could merge two real columns."""
    if not grid:
        return
    edges = [column_edge([row[c] for row in grid]) for c in range(len(grid[0]))]
    for row in grid:
        placed = sorted(((w, c) for c, ws in enumerate(row) for w in ws), key=lambda p: p[0][0])
        runs: list[list] = []
        for w, c in placed:
            last = runs[-1][-1][0] if runs else None
            near = last is not None and w[0] - last[2] <= (w[3] - w[1]) / 2
            same_line = last is not None and abs(w[1] + w[3] - last[1] - last[3]) <= w[3] - w[1]
            numbers = last is not None and is_number(w) and is_number(last)
            if near and same_line and not numbers:
                runs[-1].append((w, c))
            else:
                runs.append([(w, c)])
        for run in runs:
            if len({c for _, c in run}) < 2:
                continue
            if any(ARABIC.search(w[4]) for w, _ in run):
                run.reverse()
            on_edge = [any(abs(w[side] - x) <= ALIGNED for side, x in edges[c]) for w, c in run]
            if not any(on_edge):
                continue
            target = run[on_edge.index(True)][1]
            for i, (w, c) in enumerate(run):
                if on_edge[i]:
                    target = c
                # Stays put: a word of a column that lines up on nothing (centred text?), and a number
                # at the end, which is more likely the next column's value than part of the text.
                elif c != target and edges[c] and not (is_number(w) and i == len(run) - 1):
                    row[c].remove(w)
                    row[target].append(w)


def put(ws, row: int, col: int, v) -> None:
    """Writes a value; text always stays text. openpyxl would turn "=..." into a live formula,
    so a PDF could plant formulas (=HYPERLINK, DDE) in the workbook."""
    cell = ws.cell(row=row, column=col, value=v)
    if isinstance(v, str):
        cell.data_type = "s"


def main(src: str, dst: str) -> int:
    wb = Workbook()
    wb.remove(wb.active)
    with pymupdf.open(src) as doc:
        for pno, page in enumerate(doc, start=1):
            words = read_words(page)
            # Ruled tables first; tables without lines (e.g. printed from Excel) by text alignment.
            ruled = page.find_tables().tables
            tables = ruled or page.find_tables(strategy="text").tables
            for tno, table in enumerate(tables, start=1):
                cells = [row.cells if ruled else widen(words, row.cells) for row in table.rows]
                grid = [[inside(words, bbox) for bbox in row] for row in cells]
                if not ruled:
                    rejoin(grid)
                rows = [[cell_text(ws) for ws in row] for row in grid]
                rows = [r for r in rows if any(r)]
                if not rows or len(rows) < 2 and len(rows[0]) < 2:
                    continue
                rtl = sum(bool(ARABIC.search(c)) for row in rows for c in row) > sum(bool(c) for row in rows for c in row) / 3
                ws = wb.create_sheet(f"p{pno}-t{tno}"[:31])
                for r, row in enumerate(rows, start=1):
                    # An Arabic table reads from the right: its first column is the rightmost one.
                    for c, cell in enumerate(reversed(row) if rtl else row, start=1):
                        put(ws, r, c, value(cell))
                for cell in ws[1]:
                    cell.font = Font(bold=True)
                for col in ws.columns:
                    width = max((len(str(c.value)) for c in col if c.value is not None), default=8)
                    ws.column_dimensions[col[0].column_letter].width = min(60, max(8, width + 2))
                    for c in col:
                        c.alignment = Alignment(wrap_text=True, vertical="top")
                ws.sheet_view.rightToLeft = rtl
    if not wb.sheetnames:
        return 3
    wb.save(dst)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], sys.argv[2]))
