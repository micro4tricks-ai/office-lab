# Tests put off while the PC was loaded (owner's decision, 2026-12-22), and what they gave

The processor was at 100% from other sessions, so timings and app starts were not reliable. Run these before part 3, with nothing else running, and compare with the baseline in `docs/QUALITY-REVIEW.md`.

- [ ] The whole in-app suite: `npx playwright test -c playwright.apps.config.ts --workers=3` (baseline: 139 passed, 1 flaky, 16 skipped in 11.3 min).
- [ ] Unit tests: `npx vitest run` (baseline 204 of 205).
- [ ] `tests/e2e/pdf.spec.ts` "merging a 200-page PDF keeps the page responsive": timed out once under load after step 2.
- [ ] `tests/apps/desk.spec.ts` "a file opened with the app…" and "a whole folder…": stopped at the app's start (over 30 s) after step 3; not yet seen passing with the step 3 changes.
- [ ] `tests/apps/shell.spec.ts` "a saved HTML page becomes a PDF…": passed alone but took 1.2 min instead of 12 s.
- [ ] App start, tool opening and the 30-page scan timings (`node review/start.mjs`, `review/last.mjs`, the scan test).
- [x] Linux and Android: the CI run of the branch (`apps.yml`). At `cca22c8` (all steps in): Linux 144 passed, 1 failed, 16 skipped in 3.0 min; Android 2 of 3 parts green, the third 42 passed, 1 failed. The one failure on both was a test still asking for the old English label "Delete the scan"; fixed in the next commit. Earlier runs had found two real faults, both fixed: the saving was hidden when a picture changed format (step 3), and a broken test file.
- [ ] Android share sheet (`@capacitor/share`): written without a device; the CI emulator only proves the app builds and starts. The owner's phone is the real test.
- [ ] Sign page (step 10): `tests/e2e/pdf.spec.ts` "saved signature…" was rewritten for the new flow and not run.
- [ ] Home search focus (step 11): `tests/e2e/smoke.spec.ts` "search: '/' focuses it…" changed and not run; look at Home on a touch screen too (the box must not take the focus there).
- [ ] Look-alike tools as one (step 12): unit test `tests/unit/merged.test.ts` passes; the new in-app test in `tests/apps/shell.spec.ts` ("look-alike tools are one tool each…") was not run. By hand on the desktop: Compress PDF with "smallest" and "target size" with and without the PDF helper program (the download row must appear, the run must wait for it), and text from PDF on a file longer than 20 pages, as text and as PDF.
- [ ] Wording (step 9): unit tests pass (247); nothing was looked at in the app. Check the bottom bar on a 360px phone: the tab now reads «الماسح الضوئي» and must fit on one line.
- [ ] Home (steps 4 and 5): seen in the app at 1366x768 and 360x800, Arabic, light (`docs/quality-review/after/`). Not run: `tests/e2e/smoke.spec.ts`, `tests/e2e/first-paint.spec.ts` (both changed), the other sizes, English, dark, and a real touch screen (the search box must not take the focus there; the back button must return from a job to the jobs).
- [ ] Scanner review (step 6): seen in the app with five pictures at 1366x768 and 360x800 (`docs/quality-review/after/scan-review-*`); the five look previews took about 1.1 to 1.4 s on this PC under load. Not run: `tests/e2e/scan.spec.ts` (one test added), the scanner benchmark (the finder, the looks and the export were not touched; the review only calls the same page maker for small previews), and a real phone, where the previews will take longer and must not slow the first export.

## Run on 2026-12-22 evening, with the PC quiet (processor at 9%), at `6a0e116` plus one test line

- Whole in-app suite on Windows (`--workers=3`): 144 passed, 3 failed, 14 skipped in 6.3 min (baseline 139 passed, 1 flaky, 16 skipped in 11.3 min). The three were my run, not the app: I left out `APP_NAME=desktop`, so two browser-only scanner tests ran instead of being skipped and the tool count expected the website's 114. Run again with it: `smoke`, `first-paint`, `scan`, `scan-camera`, `scan-nogpu` gave 26 passed, 2 skipped, 0 failed. The count test now asks the page whether it is the app.
- Unit tests: 249 passed, 1 skipped (baseline 204 of 205).
- App start: 1.06, 1.07, 1.18 s (baseline 1.06 to 1.28 s).
- A tool's page on screen after the click, from an idle Home: 81 to 216 ms over five tools (`review/open.mjs`; baseline about 170 ms). `review/last.mjs` printed 667 ms because it clicks while Home is still loading its pictures and then waits for the network to go quiet; that number is not comparable.
- Five pictures into the scanner: 1.92 and 2.00 s (baseline 1.9 s). The five look previews then take about 0.87 s in the background.
- Memory after a short session: 653 MB (baseline 771 MB after a longer one; not a like-for-like comparison).
- The tests listed above as timed out or stopped under load (200-page merge, the two desk tests, HTML to PDF) passed in this whole-suite run.

- Compress PDF after the merge, in the app with the real helper program (`review/merged.mjs`, `photo.pdf`, 47.5 KB): medium 23.8 KB; "smallest possible" first gave back the same 47.5 KB (the helper program could not beat a file of photos), which made the label untrue. Now both ways run and the smaller is kept: 19.8 KB. A target of 0.3 MB on this small file returns it unchanged, with the "kept the original" note. Without the helper program: the two choices are offered, choosing one shows the download row and the run waits. Home has 112 tiles and no tile for the two old tools; the old page `ocr-pdf-server` still opens.

- Helper programs on Windows (`ENGINES=1`, with `engines`, `shell`, `desk` and `pdf` specs): 47 passed, 1 failed, 3 skipped. The one was the old test of the download screen, which expected no file field before the download; step 8 changed that on purpose. Rewritten for the new flow (give the file, the run waits, download, run) and passed: step 8 is proven in the real app.
- CI at `6a0e116`: Linux all green.

Still not done: text from a PDF longer than 20 pages, English and dark screenshots at every roadmap size, a real phone (share sheet, touch, the back button from a job), Linux by hand, the installer.

## After part 3 (the independent check and its fixes), 2026-12-22 night

- Whole in-app suite on Windows with `APP_NAME=desktop`: **147 passed, 0 failed, 16 skipped in 6.1 min** (baseline 139 passed, 1 flaky, 16 skipped in 11.3 min).
- Unit tests: 256 passed, 1 skipped.
- What the check found and what was done: `docs/quality-review/PART3.md`.
- CI at `a0e6d99` (the part 3 fixes): Linux green; Android green on the second try. The first try timed out once in "a damaged or locked file among files to merge" on the emulator (2 min limit); the same test passed on Windows, on Linux and on the re-run. Watch it: if it times out again it is not chance.
