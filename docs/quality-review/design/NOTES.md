# Design mock-ups: version A and version B

Static pictures only, no app code changed. Sources are in `web/review/design/` (git-ignored): `build.mjs` writes six HTML pages that link the real `tokens.css`, `global.css` and `components.css` plus a small `mock.css`; `shoot.mjs` renders them with Playwright's Chromium. Phone is 360x800 at scale 2, desktop is 1366x768 at scale 1.25. Arabic, light theme, real tool ids, labels, hues and icons from `tools-ui.json` and `static/tool-icons`.

To rebuild, from `web/`: `node review/design/build.mjs`, then `node review/design/shoot.mjs`.

## The pictures

Version A, "the current design brought to its best":

- `a-home-phone.png`: Home with the wide teal «امسح ورقة» card, the «المستخدمة مؤخرًا» strip of small tiles, then the first groups in the new order.
- `a-home-desktop.png`: Home with two doors side by side (drop files, scan a page), the recent tools as one compact line without a card, then the group cards in the new order.
- `a-tool-phone.png`: merge result with a first-page preview, «5 صفحات، 51.2 كيلوبايت», editable name, next tools, and «حفظ» + quiet «مشاركة» pinned at the bottom.
- `a-tool-desktop.png`: the same result with a large preview beside the name field and «حفظ», the after-save line with «إظهار في المجلد», next tools under it, and the three merged files in the side pane.
- `a-scan-phone.png`: scanner review with the pages first and large (two per row), a one-line instruction, and a pinned sheet holding the look strip and «تصدير».
- `a-scan-desktop.png`: all five pages plus «أضف صفحة» visible at once in the centre, the look strip under them, and the export options (name, format, paper, quality with size, searchable text) in the side pane.

Version B, "start from the job":

- `b-home-phone.png`: large search, the two doors «امسح ورقة» and «افتح ملفًا», then «ماذا تريد أن تفعل؟» with job cards in two columns (three rows on the first screen).
- `b-home-desktop.png`: the same on one screen without scrolling: search, two doors, eight job cards 4x2, the recent line, and «كل الأدوات (114)».
- `b-tool-phone.png`: the merge result under a three-step strip (الملفات, الإعدادات, النتيجة) with the result step active.
- `b-tool-desktop.png`: the same; the strip also says what each finished step held (3 files and 5 pages, the chosen order), so there is no side pane.
- `b-scan-phone.png`: one large page with previous/next, the filmstrip of the five pages under it, look chips, «تصدير» pinned.
- `b-scan-desktop.png`: large page in the centre, the filmstrip as a column at the side, look chips under the page, the same export pane as A.

Extra, not asked for: `a-home-*-full.png` and `b-home-*-full.png` show the whole Home page, so the group order and the merged look-alike tiles below the first screen can be checked.

## Which version is stronger

**Phone: B.** On a 360px screen A still opens on chrome (brand row, search, tabs, scan card, recent strip) and the first group only starts at the bottom of the screen; the person must scroll through about 90 tiles to find anything outside the first groups. B shows the two doors and six of the eight jobs on the first screen, in words an office employee uses, and each card still shows real tiles so it is not a text list. The cost is one extra tap to reach a tool, which the recent line and search offset for repeat users. For the scanner, B is also better on the phone: one large page is how people check a scan, while A's two-per-row grid is better only for reordering.

**Desktop: A, with B's result strip.** At 1366x768 A shows the two doors, the recent line and three full rows of groups (about 38 tools) on the first screen, and the colour tiles are quick to scan with a mouse; hiding them behind eight cards on a wide screen wastes the space and adds a click. B's Home is cleaner and would suit a first-time user, but a daily user loses the direct view. For the tool result the two are nearly the same; B's three-step strip is a cheap addition to A that tells the person where they are. For the scanner on desktop A is stronger: all five pages are visible at once and the look applies to all of them, which is the real decision on that screen.

## Where the mock-ups leave the real components or the brief

- **Home rows (A, desktop)** are placed by hand, not by `packShelves`. Rows hold 14, 12 or 8 tools; the last group «صيغ البيانات» (4 tools) sits alone and does not end flush, because 112 tools do not divide evenly into the requested order.
- **Recent tools on phone** include «PDF إلى Word» and «Word إلى PDF» as the brief listed, but both are marked `desktopOnly`, so a real phone would never show them there. The phone groups follow today's behaviour: tools a phone cannot run are in the marked group at the end.
- **The requested group order on phone** puts two thin groups first: «تحويل إلى PDF» has only 2 tools a phone can run and «تحويل من PDF» has 3, so the first two cards are half empty. Worth deciding before building: merge them on phone, or start the phone with «ترتيب ودمج PDF».
- **Phone tabs and the recent strip** still scroll sideways inside their own row (the page does not). A fade was added at the far edge so the cut item reads as "more", which the real phone tabs do not have today.
- **Scanner pages on desktop (A)** are not bigger than today: to show two full rows and the look strip at 768px tall they are about 150px wide. They are first (the two-line instruction card is gone). On phone they are the same width as today but start about 100px higher.
- **Page cards** move the page number and the three-dots button to a footer row under the page, so the button no longer covers the document as it does in `j1-2-review.png`. On phone the button keeps its 48px touch area but the row is 36px tall.
- **New classes** (all in `mock.css`): `.doors`, `.scandoor`, `.door`, `.recent8`/`.rtool`, `.jobs`/`.job`/`.fan`, `.res*` for the result layout, `.gsteps` for the step strip, `.looks`/`.look`, `.film`, `.bwell`, `.lookchips`. Everything else is the real class.
- **Result screen**: the real `.preview` is hidden on phone by `components.css`, so the preview uses a new `.respage`. The picture shows the state just after saving on desktop (button plus «حُفظ في مجلد «المستندات»» and «إظهار في المجلد»). Three more next tools follow the five requested ones on desktop, one on phone.
- **Look previews and scanned pages** are drawn SVG pages (a maintenance report with a table and a stamp) recoloured per look, not real camera output.
- **Job cards (B)**: the one-line texts and the choice of the three or four tiles in each fan are my proposal. The phone line for «حوّل» is shorter than the desktop one so it fits two lines.
- **File name with a date**: «مسح 2026-12-22» in a right-to-left field displays as 22-12-2026 unless a left-to-right mark precedes the date. The mock-up adds the mark; I did not check what the app does.
- Dark theme, English, and the 600 to 1023px tablet width were not drawn.
