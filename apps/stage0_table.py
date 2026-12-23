"""Writes the table of every tool by platform into docs/APPS-STAGE-0.md.

First written in stage 0 from estimates; the desktop column holds real results since stage 3
(helper programs and AI models are downloaded from inside the app). The Android column is stage 4's.
"""
import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
tools = json.loads((root / "web/src/lib/site-config.json").read_text("utf8"))["tools"]
OK, WORK, NO = "✅ تعمل", "🔧 تحتاج شغلًا", "❌ غير ممكنة دون إنترنت"

ENGINE = {}
for ids, engine in {
    "word-to-pdf excel-to-pdf powerpoint-to-pdf convert-to-pdf pdf-to-pdfa": "LibreOffice",
    "html-to-pdf url-to-pdf url-to-image": "",
    "pdf-to-word pdf-to-excel": "Python مع pdf2docx وpdfplumber",
    "compress-pdf-strong repair-pdf": "Ghostscript وqpdf",
    "ocr-pdf-server": "OCRmyPDF",
    "ebook-convert epub-to-pdf pdf-to-epub mobi-to-epub": "Calibre",
    "document-convert latex-to-word word-to-latex": "pandoc",
    "media-convert": "FFmpeg",
}.items():
    for i in ids.split():
        ENGINE[i] = engine

# Known faults, said in the table itself.
FAULT = {
    "pdf-to-word": "عيب معروف: نص الصفحة المدوَّرة يضيع",
    "remove-background": "وضع «أي شيء» يفشل على بعض بطاقات الرسوم",
}
MERGED = {"compress-pdf-strong": "ضغط PDF", "ocr-pdf-server": "استخراج النص من PDF"}

MODEL = {"translate-document": "235 MB", "remove-background": "121 MB", "upscale-image": "5 MB"}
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
        d, a = OK, NO
        why = f"الحاسوب: ببرنامج مساعد يُنزَّل من داخل التطبيق ({ENGINE[i]})" if ENGINE[i] else "الحاسوب: بمتصفح التطبيق نفسه"
        if i in URL:
            why += ". تحتاج إنترنت بطبيعتها لفتح الصفحة"
        elif i == "html-to-pdf":
            a, why = WORK, why + ". أندرويد: ممكنة عبر طباعة النظام"
        if i in MERGED:
            why += f". في التطبيقات صارت اختيارًا داخل «{MERGED[i]}»"
    elif i in MODEL:
        d, a = OK, WORK
        why = f"الحاسوب: النموذج يُنزَّل من داخل التطبيق ({MODEL[i]}). أندرويد: شاشة التنزيل لم تُبنَ بعد"
    else:
        d, a = OK, WORK if i in ANDROID else OK
        why = f"أندرويد: {ANDROID[i]}" if i in ANDROID else ""
    for k, v in (("d", d), ("a", a)):
        count[k][v] = count[k].get(v, 0) + 1
    if i in FAULT:
        why = f"{why}. {FAULT[i]}" if why else FAULT[i]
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
