# Rozma quality review, part 1 (2026-12-22)

Branch `apps-quality`, made from `apps-stage-3` at `1800b42`. No app code was changed. Everything marked **measured** was seen or timed in the real desktop app (Electron on the app build, Windows 11, this PC), driven by the scripts in `web/review/` at the window sizes named. **Opinion** marks a judgement. Pictures are in `docs/quality-review/`.

Not tested here, and said plainly: a real phone (camera, speed, touch), Linux by hand (only the automatic tests ran there, on the previous commit), the installer, and the two AI image tools.

## Baseline (to compare after any change)

| What | Result |
|---|---|
| Unit tests | 204 passed, 1 failed, 1 skipped. The failed one (`docx.test.ts`, Word to HTML) passed alone: it fails only while the PC is loaded |
| Tests inside the desktop app | 139 passed, 1 failed, 16 skipped in 11.3 min. The failed one (`excel-to-sql`, timed out at 1.4 min) passed alone in 2.5 s |
| App start to a usable Home | 1.06 to 1.28 s over nine starts (median 1.17 s) |
| Opening a tool from Home | about 170 ms to the tool's screen (ten tools; the script's own 500 ms quiet wait removed) |
| 30 photos of 12 megapixels in one scan (existing test) | 49.7 s, while two other test workers were running |
| Five photographed pages brought into the scanner | 1.9 s |
| Merge 3 PDFs | 0.2 s |
| Compress 20 photos | finished; timing not reliable (my script waited for the wrong sign) |
| Arabic OCR of a photographed letter | 2.9 s, 96.3% of characters right; the mistakes are in the date's digits |
| Word to PDF | 14.7 to 17.8 s the first time after the app starts, 6.5 s the second time |
| PDF to Word | 0.9 s |
| Memory after a working session | 771 MB for the whole app |

## The eight jobs

| # | Job | Steps today | What went wrong or slowed me down |
|---|---|---|---|
| 1 | Scan 5 papers, one PDF | Scanner, choose pictures, Export, Create PDF, Save: 5 | Nothing serious. The looks strip shows drawings, not my page. Export is good: name with the date, size per quality |
| 2 | Merge 3 PDFs, reorder pages, compress | Merge (2), then Home, find "Organize", choose the file again (4), then Compress from the result (2), Save | After a merge, "Organize pages" is not among the eight next tools (it is after a compress). The merged file must be found again by hand. The merge result shows "2% smaller, saved 982 bytes", which means nothing for a merge, and no page count |
| 3 | Sign and stamp a PDF | Open, file, draw or picture, place, save: 5 | Seven buttons before the first signature exists: four ways to add, and three "save your…" buttons for things not made yet. "Save the signed file" is lit before anything is placed |
| 4 | Word to PDF, PDF to Word, first time | Tool, Download (359 MB), wait, file, Convert, Save | The download card comes before the file can be given, so the wait cannot overlap. The bar stays at 0% for the whole 15 s conversion. PDF to Word took a scanned PDF and gave back a Word file holding one picture, with no word about OCR (PDF to Excel does say it) |
| 5 | Arabic text from a photo | Tool, file, Extract, Copy: 4 | Text is right. The result shows "97% smaller, saved 23.6 KB" for a text file, and the next tools offered are Markdown to HTML, WhatsApp chat, ZIP, Rename, e-book converter |
| 6 | Compress 20 photos | Tool, files, Compress, Save all: 4 | No total ("20 photos, 906 KB to 500 KB"). "Save all" makes a ZIP on the desktop, so the employee must unzip 20 photos; saving straight into a folder exists only when a whole folder was given |
| 7 | Find a tool by typing | — | 38 of 99 everyday words find nothing (list below) |
| 8 | Mistakes | — | See the table below |

Job 7, **measured** (`docs/quality-review/search-queries.json`): nothing found for «سكانر», «اسكانر», «مسح ضوئي», «تصوير ورق», «زيب», «بوربوينت», «اكسيل», «حذف صفحة», «تحويل صورة لنص», «تقليل الحجم», «ضم ملفات», «شيل الباسورد», «رقم سري», «هوية», «بطاقة», «لوجو», «كيو ار», «سكرين شوت», and for every typing slip tried («دمح», «ظغط», «تحوبل», «كومبرس»). «تحويل pdf الى word» finds nothing because every word must match and «الى» is not in the name. «لف» finds 46 tools because it is inside «ملف». The scanner, My files, Chains and Settings are not found by search at all: search knows tools only.

Job 8, **measured**:

| Mistake | What the app does | Verdict |
|---|---|---|
| Protected PDF given to Compress | Takes the file, fails on run: "enter the password in the tool «Unlock PDF»" | Dead end: no password box here, no button to that tool. DESIGN.md §9 says the field must be right there |
| Wrong password in Unlock PDF | The same sentence, telling me to go to the tool I am in | Confusing |
| Damaged PDF among files to merge | Takes it, fails on run with "an unexpected error happened" | Should say this file is damaged, and offer to merge the others |
| Wrong kind of file | "This kind of file is not supported in this tool" | Fine |
| Cancel halfway | Stops in 0.07 s, file and settings kept | Good |
| Closing the app in the middle of a scan | Covered by the existing tests (the scan is kept and offered again); seen in My files as "a scan kept on your device" | Good |
| A 215 MB PDF in Compress (limit 200 MB) | Says at once "the file is larger than the limit (200 MB)", one button: choose another file | Clear, but no way out is offered (DESIGN.md §9 asks for one, such as splitting it). The same screen spells the unit two ways: «215 ميغابايت» and «200 ميجابايت» |

## Verdict by area

| Area | Verdict | Why |
|---|---|---|
| The idea (offline, free, one app for every file job, Arabic first) | **Keep** | It is the one thing none of the five compared apps offers together (see `quality-review/competitors.md`): they upload, limit, or lack Arabic OCR |
| Home | **Improve** | Order and doubles, below. The tile grid itself is good and the owner chose it |
| Search | **Replace the matching** | 38% of everyday words fail. This hurts most on the phone, where search is the only quick way through 114 tools |
| Tool page before and during | **Keep**, small fixes | Clear, one main button, fast. Progress for engine tools sits at 0% |
| Tool page after (result) | **Improve** | One result panel for every kind of job gives wrong pictures (size bars for a merge or OCR) and weak next steps |
| Errors | **Improve** | Three of five tried end in a dead end or the wrong sentence |
| Scanner | **Keep** | Fast, clear, export is better than most. Small gains: real previews for looks, a bigger way in from Home |
| My files, Chains, Settings | **Keep** | Clean and understandable. Settings shows program names (Ghostscript, qpdf, pdf2docx) a non-technical person does not need |
| First launch | **Keep** | Opens on Home with nothing to accept; correct for this app |
| Visual design, dark theme | **Keep** | Consistent, own look, dark theme holds. Tile colour rule is broken in one group (below) |
| Wording | **Improve** | Leftovers from the website and mixed spellings (below) |
| Output quality | **Keep** | Arabic in Word to PDF and Excel to PDF looked right; CSV keeps Arabic and opens in Excel (BOM) |
| Speed and memory | **Keep** | Start about 1.2 s, tools open at once. First Word conversion 15 s is LibreOffice starting |
| Accessibility | **Keep**, one fix | Focus rings present, 200% text has no sideways scrolling. Search is the ninth Tab stop on Home |

## The owner's five suspicions

| Suspicion | Verdict | Evidence |
|---|---|---|
| TOML, YAML, XML on the first screen while PDF to Word needs scrolling | **Confirmed at 1280x800 and 1366x768, not at 1600x1000 in today's build** | At 1280x800 the four data-format tools are fully on the first screen and the "PDF to Word" tile in its group is at y=822, under the fold. At 1600x1000 today PDF to Word is visible twice and the data formats are not on the first screen. The packing script fills row ends with small groups, and "data formats" is the smallest |
| Merge, Split, Sign, Images to PDF twice on the first screen | **Confirmed, and more** | At 1600x1000: 65 tiles, 55 different tools, 10 doubled. At 1920x1080: 12 doubled. On the phone the first screen is 12 tiles of which Merge and Split are doubled |
| Look-alike pairs could be one tool with an option | **Confirmed for both** | `compress-pdf` already has a "strong" level and `compress-pdf-strong` adds a target size; PDF24, iLovePDF, Smallpdf and Stirling each have one Compress. `ocr-pdf-server` on the desktop already runs the app's own OCR with "all pages". Needs the owner's approval before any merge |
| Tile colour means job in some groups, format in others | **Confirmed** | "Convert to PDF" holds six colours in eight tiles and "Convert from PDF" four, by the other format; every other group has one colour for the job. DESIGN.md §1 says colour is the file family. Both rules are defensible; mixing them in the two groups people use most is what blurs it. **Opinion**: keep it, the Word-blue and Excel-green are what people look for |
| The scanner has only a small camera button and a tab on the phone | **Confirmed, and the button is not the scanner** | The round camera button on Home takes one photo and suggests tools for it (read in the code and in the emulator pictures; not tried on a real phone). The scanner is only the second tab. Two camera ways in that do different things |

## Problems, by how much they hurt

1. **Search fails on everyday words** (measured). Fix: a list of other names per tool (colloquial, Gulf and Egyptian, transliterated), drop joining words, allow one typing slip, match whole words before parts, and let search find the scanner and the other screens.
2. **The scanner is hard to notice from Home** (measured) and the camera button does something else. Fix: one clear door to the scanner on Home.
3. **Home repeats tools and puts rare ones above common ones** (measured). Fix: a tool once per screen, groups in order of how common the job is, data formats last.
4. **Errors that end nowhere** (measured): protected file, wrong password, damaged file in a batch.
5. **The result screen is the same for every job** (measured): size bars where size is not the point, next tools that do not follow the job, nothing after saving on the desktop (no "show in folder"), 20 photos saved as a ZIP.
6. **PDF to Word accepts a scanned PDF silently** (measured). Fix: notice a PDF with no text and offer "extract the text first".
7. **Engine tools: download before the file, and a bar stuck at 0%** (measured). Fix: take the file first and download meanwhile; show a moving "working" state with the seconds passed when no percent exists.
8. **Look-alike tools** (measured, needs approval): 114 tiles could be about 110 with nothing lost.
9. **Wording** (measured): «ميغابايت/غيغابايت» in the engine cards against «ميجابايت/كيلوبايت» everywhere else; "kept in this browser" («تم الحفظ في هذا المتصفح») and "a browser that supports WebGPU (Chrome or Edge)" inside an app; «عبر LibreOffice» and program names in descriptions; «ثلاث خطوات» filler on every empty tool page.
10. **Sign page shows saving before making** (opinion): the three "save your…" buttons belong after a signature exists.
11. **Keyboard** (measured): on Home, search is the ninth Tab stop.

Things I looked for and did not find: sideways scrolling at any of the nine sizes, cut text at 200%, broken dark theme, console errors in normal use (one only: the damaged-PDF case).

## The owner's earlier decisions

All stand. One note, not a change: "no text-only tool lists" and "no long category list at the side" are right for this app; search results already show tiles with names, which fits.

## Design decision

Twelve pictures in `docs/quality-review/design/` (drawn with the real tokens, components, tool names and icons; static, not the app), with the designer's notes in `design/NOTES.md`. Open `docs/quality-review/عرض-التصميم.html` to see them side by side.

- **A, the current design at its best:** a scanner door beside the drop target, the person's own recent tools as one compact line (so no tool is doubled), groups ordered by how common the job is, look-alike pairs as one tile, a result screen made for the job, scanner review with the pages first and real previews of each look.
- **B, start from the job:** Home is search, two doors (scan a page, open a file) and eight job cards named by verbs, each showing real tiles; all 114 tools one tap further. Result with a three-step strip. Scanner review as one large page with a filmstrip.

**My choice: A on the computer and the tablet; B's Home and B's scanner review on the phone; A's result screen everywhere.** One design that changes with the width, as DESIGN.md §6 already does.

- On a wide window A shows the two doors, the recent line and about 38 tools at 1366x768, each one click away. B hides them behind eight cards and adds a click for someone who uses the app daily. A wins plainly there.
- On a 360px phone A's first screen is spent on the header, tabs, door and recent line; the first group starts at the bottom and about 90 tiles follow. B's first screen holds the two doors and six of the eight jobs in the words an employee uses. The cost is one more tap for a tool that is neither recent nor searched.
- Result screen: A. B's three-step strip repeats what the page already shows and takes a row on the phone (opinion).
- Scanner review: a grid of pages is right with a mouse (reorder, see all); one large page with a filmstrip is how a scan is checked on a phone.

Risks of this choice: two Home layouts to keep right instead of one; the roadmap's "at least 50 tools visible at 1920x1080" still holds on the desktop but the phone no longer opens on tiles. If the owner prefers one layout everywhere, A everywhere is the safe answer.

Open points the pictures raised: on the phone only 2 tools of "Convert to PDF" and 3 of "Convert from PDF" can run, so the desktop group order must not be copied to the phone; and recent tools must skip what the device cannot run.

## Work plan (after approval; one commit per step, tests and a look in the running app after each)

| # | Step | Benefit | Risk |
|---|---|---|---|
| 1 | Search: other names per tool (colloquial, Gulf, Egyptian, transliterated), joining words dropped, one typing slip allowed, whole words before parts; the scanner and the other screens found too. The 99-word list becomes a test | The biggest measured failure goes: target under 5 of 99 with nothing found | Low. Wrong first results if the word list is careless; the test guards it |
| 2 | Errors with a way out: password box in place for a protected PDF (in every PDF tool), the right sentence for a wrong password, the damaged file named with "merge the others", a way out for a file over the limit | No dead ends in job 8 | Low to medium: touches the shared runner |
| 3 | Result screen by kind of job: no size bars where size is not the point, page count, name that can be changed, next tools that follow the job (Organize after Merge), "show in folder" after saving on the desktop, many results saved into a folder instead of a ZIP | Jobs 2, 5 and 6 get shorter and clearer | Medium: every tool ends on this screen. All in-app tests must stay green |
| 4 | Home on the computer (A): scanner door, recent line instead of the doubled "most used", group order, data formats last | The first screen shows more different tools and the strongest feature | Medium: the packing script and the Home tests change |
| 5 | Home on the phone (B's): two doors, eight job cards, recent line, "all tools". The camera button that is not the scanner goes | The phone opens on what people came for | Medium to high: a new layout; needs the owner's look on a real phone |
| 6 | Scanner review: looks shown on the real page; on the phone one large page with a filmstrip | Checking a scan is easier | Medium. Page finder, looks and export are not touched; the benchmark is re-run anyway |
| 7 | PDF to Word notices a PDF with no text and offers to extract the text first | The result matches what was expected | Low |
| 8 | Engine tools: the file first and the download meanwhile; a moving "working" state with seconds when there is no percent | The first Word job feels shorter, and no bar frozen at 0% | Low to medium |
| 9 | Wording pass, Arabic and English: one spelling for units, no "browser" in the app, no program names in descriptions and Settings, the "three steps" filler removed | Reads like one careful app | Low |
| 10 | Sign page: saving a signature offered after one exists; the save button waits for the first placed item | Less to read before the first action | Low |
| 11 | Search first in the Tab order on Home | Keyboard users | Low |
| 12 | Only with the owner's approval: `compress-pdf-strong` into Compress as "smallest size / target size"; `ocr-pdf-server` into "text from PDF" | 114 tiles become 112 with nothing lost | Medium: ids appear in chains, right-click actions and tests; old ids must keep working |

Part 3 then repeats the eight jobs with a fresh reviewer and compares with the baseline above.
