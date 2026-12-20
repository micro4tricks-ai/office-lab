"""Writes the table of every tool by platform into docs/APPS-STAGE-0.md (stage 0, apps roadmap)."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
tools = json.loads((root / "web/src/lib/site-config.json").read_text("utf8"))["tools"]
OK, WORK, NO = "✅ تعمل", "🔧 تحتاج شغلًا", "❌ غير ممكنة دون إنترنت"

ENGINE = {}
for ids, engine in {
    "word-to-pdf excel-to-pdf powerpoint-to-pdf convert-to-pdf pdf-to-pdfa": "LibreOffice",
    "html-to-pdf url-to-pdf url-to-image": "متصفح التطبيق نفسه (دون تنزيل)",
    "pdf-to-word pdf-to-excel": "حزمة Python (غير مذكورة في الخطة)",
    "compress-pdf-strong repair-pdf": "Ghostscript وqpdf",
    "ocr-pdf-server": "OCRmyPDF",
    "ebook-convert epub-to-pdf pdf-to-epub mobi-to-epub": "Calibre",
    "document-convert latex-to-word word-to-latex": "pandoc",
    "media-convert": "FFmpeg",
}.items():
    for i in ids.split():
        ENGINE[i] = engine

MODEL = {"translate-document": "نموذج ترجمة 118 MB لكل اتجاه", "remove-background": "نموذج 7 MB", "upscale-image": "نموذج 5 MB"}
ANDROID = {
    "hijri-date": "التحويل يعمل، لكن اسم الشهر يظهر ميلاديًا",
    "markdown-to-pdf": "المعاينة تعمل، والطباعة وحفظ PDF لا يعملان بعد",
    "invoice-maker": "الفاتورة والمعاينة تعملان، والطباعة وحفظ PDF لا يعملان بعد",
}
URL = {"url-to-pdf", "url-to-image"}

rows, count = [], {"d": {}, "a": {}}
for t in tools:
    i, name = t["id"], t["ar"]["name"]
    if i in ENGINE:
        d, a, why = WORK, NO, f"سطح المكتب: {ENGINE[i]}"
        if i in URL:
            why += ". تحتاج إنترنت بطبيعتها لفتح الصفحة"
        elif i == "html-to-pdf":
            a, why = WORK, why + ". أندرويد: ممكنة عبر طباعة النظام"
    elif i in MODEL:
        d = a = WORK
        why = f"تعمل فعلًا عند وجود النموذج؛ الناقص هو شاشة تنزيله ({MODEL[i]})"
    else:
        d, a = OK, WORK if i in ANDROID else OK
        why = f"أندرويد: {ANDROID[i]}" if i in ANDROID else ""
    for k, v in (("d", d), ("a", a)):
        count[k][v] = count[k].get(v, 0) + 1
    rows.append(f"| {len(rows) + 1} | {name} | {d} | {a} | {why} |")

total = ["| | ويندوز ولينكس | أندرويد |", "|---|---|---|"]
total += [f"| {s} | {count['d'].get(s, 0)} | {count['a'].get(s, 0)} |" for s in (OK, WORK, NO)]
doc = root / "docs/APPS-STAGE-0.md"
text = doc.read_text("utf8")
for mark, lines in (("TOTAL", total), ("TABLE", ["| # | الأداة | ويندوز ولينكس | أندرويد | السبب |", "|---|---|---|---|---|", *rows])):
    a, b = f"<!-- {mark} -->", f"<!-- /{mark} -->"
    head, rest = text.split(a, 1)
    text = head + a + "\n" + "\n".join(lines) + "\n" + b + rest.split(b, 1)[1]
doc.write_text(text, "utf8", newline="\n")
print("\n".join(total), len(rows))
