# Part 3: the independent check, and what was done about it

A fresh reviewer (Fable model, no part in the building) repeated the eight jobs in the real Windows app on 2026-12-22 and tried to break what is new. It changed no code. Its scripts are in `web/review/part3/`; its pictures and saved files (30 MB) stay on the owner's disk in `docs/quality-review/part3/` and are not in git.

Its verdict: the new Home, search, result screen, scanner review and merged tools work, and nothing is slower than the baseline. It found faults; they are listed here with what happened to each.

## The eight jobs, before and now

| # | Job | Steps before | Steps now | Result file |
|---|---|---|---|---|
| 1 | Scan 5 papers | 5 | 5 | Real PDF, 5 A4 pages, Arabic text layer |
| 2 | Merge 3, reorder, compress | 9, the file found again by hand | 9, the file is carried along and "Organize" is the first next tool | 5 pages in the new order, 51.2 KB to 28 KB |
| 3 | Sign and stamp | 5 | 5 | Both pictures on page 1 |
| 4 | Word to PDF, PDF to Word | 6 the first time | 4 each; the file can be given while the helper program downloads | PDF right; see "PDF to Word" below |
| 5 | Arabic text from a photo | 4 | 4 | 96.3% right, as before; no size bars, sensible next tools |
| 6 | Compress 20 photos | 4, into a ZIP | 4, straight into a folder | 20 real JPGs, 1.2 MB to 647 KB |
| 7 | Find a tool | 38 of 99 words found nothing | 0 of 99 | |
| 8 | Mistakes | 3 of 5 were dead ends | See below | |

Timings (baseline, now): app start 1.06 to 1.28 s, 1.02 to 1.14 s; a tool's page about 170 ms, 77 to 150 ms; five pictures into the scanner 1.9 s, 1.84 to 2.05 s; merge 0.2 s, 0.13 to 0.19 s; Arabic OCR 2.9 s, 1.9 s; Word to PDF first run 14.7 to 17.8 s, 15.8 s. Nothing is slower beyond noise.

## Fixed after the check

- **A PDF cut short came back as a success** with blank pages, alone and inside a merge (the fault was there before this work). The end of the file is now checked: it is called damaged, and in a merge it is named. Test added.
- **A locked PDF in Sign, Edit, Fill form and Organize** said "damaged", and Organize ended in a dead end. The password is now asked before the editor opens. Test added.
- **Scanner: pages added after a look was chosen for all pages** came in another look. They now take the chosen look.
- **Scanner: the look previews were made again** each time a page's buttons were touched. On the computer they are made on the first page only.
- **Compress PDF: "smallest possible" was not the smallest** (a small target size goes lower). The choice is now named for what it does: «أقوى ضغط (جودة أقل)», "Strongest (lower quality)". For a target size the app's own way is tried too, so a target the helper program missed is met when it can be.
- **The way out of a scanned PDF** in PDF to Word ended in a text file. It now opens the text tool set to "searchable PDF", and PDF to Word is among the next tools.
- **Home: one tool carried two names** (the shortcut line and its tile). The line uses the tile's name. DESIGN.md said "no tool twice on Home's first screen"; that was untrue for the shortcut line (it repeats tools by design, as in the mock-up the owner chose) and now says what is true: the large tiles are never doubled.
- **Search**: «سكنر», «جواز سفر», «توقيع الكتروني» found nothing; «مسح» did not find the scanner; «صورة الى pdf» gave the wrong tool first. Words added, tests added.
- **Keyboard**: in the search box Enter opens the first answer and the down arrow moves to it.
- **Sign page**: a new item landed exactly on the last one (a stamp hid the signature); each lands a little aside now. "Keep it for later" was under the page, out of view; it is beside the tools.
- **Wording**: «ك.ب» is «كيلوبايت»; «بمتصفح Chromium» is gone from HTML to PDF; the target-size unit reads «ميجابايت» in Arabic.

## Decided by the owner on 2026-12-23 and fixed in 1.0.1

- **PDF to Word lost the text of a turned page.** Cause: the helper gives the text's places in the page's own frame and the page's size in the turned one, so the text fell outside the page and was cut. A page turned for the reader is now given its own frame back before conversion. Measured on the words that are on page 2 only: 0 of 6 before, 6 of 6 after, for a quarter turn and a half turn; pages stored sideways that look upright were right before and still are. Tried in the real app with the helper program downloaded from the internet. The page arrives upright in Word (a Word page cannot lie on its side with its text).
- **Scanner, black and white in poor light** filled the page with specks. In poor light the page is now smoothed over a wider patch and a point must be darker than its surroundings by more to count as ink. On the twenty test photos (`web/review/scan-bw.mjs`): the four low-light pages went from about 280 KB and 7.9% black to about 70 KB and 3.9%; the other sixteen changed by 0.2% at most. The export time of such pages was not measured again.
- **A file over a tool's limit** is offered the tools that make it smaller first (a PDF: compress or split; a picture: compress or resize), only when they can take the file themselves.
- **Words:** «الهاتف» and «الحاسوب» everywhere (search still finds «موبايل»); "OCR" stays in brackets after the plain words.
- **The scanner's tab** in the bar at the bottom of a phone says «الماسح», on one line.

## Still open (smaller things)

- Merge still shows no page count; merge, organize and compress keep the first file's name; 20 photos show no total; "delete saved items" does not ask first; light, medium and strong sometimes return a file barely smaller with no note; after a password the result is saved without it and the screen does not say so; the Unlock tool says "type the password" after a wrong one; the keyboard path after a result (Save is 11 Tabs away) and the scanner's delete dialog does not hold the focus.

## Not tested by anyone yet

A real phone (touch, camera, the share sheet, the back button from a job), downloading a helper program from the internet, the installer, Linux by hand, the two AI picture tools, 200% text, English wording on every tool page.
