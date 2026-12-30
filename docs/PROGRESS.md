# Progress
Current work: **the apps** (`office-lab-apps-roadmap.md`, the source of truth since 2026-12-20). Stage 0 approved; stage 1 (the chosen design) approved and merged; stage 2 (scanner) merged (PR #16), the owner's phone test still to be reported; stage 3 (desktop) in progress on branch `apps-stage-3`. Decided 2026-12-20: physical scanners postponed; photos from the phone by QR over Wi-Fi belong to stage 3.
The website and server phases below are finished history; the owner stopped developing them on 2026-12-20.
Roadmap order agreed 2026-12-18: Stage 3 Part A first (done), then Stage 1 (done, live), Stage 2 (done, live), then Stage 3 Part B (admin dashboard: done, awaiting the owner's OK).

## Quality review (branch `apps-quality`, from `apps-stage-3`; comes before the rest of stage 3)
Brief: the owner's `rozma-fable-prompt.md` (2026-12-22). Part 1 is `docs/QUALITY-REVIEW.md` with its pictures in `docs/quality-review/`. The owner chose design A on the computer and B on the phone, a Share action, «المسح الضوئي» for scanning, and approved making the look-alike tools one.
- [x] Part 1: review, measurements, two designs, plan.
- [x] Step 1 search: everyday Arabic and English words find the tool; pages are found too.
- [x] Step 2 errors: a locked PDF is asked for its password in place; a bad file in a merge is named and the rest can go on.
- [x] Step 3 result screen: made for the job (no size bars after a merge), where the file went with "show in folder", many results into a folder.
- [x] Share on Android through the system's share sheet (`@capacitor/share`, MIT). Not yet tried on a phone.
- [x] Step 7: a scanned PDF given to PDF to Word, Excel or EPUB is noticed, with a way to extract its text first.
- [x] Step 8: the file can be chosen while a helper program downloads; seconds instead of a bar stuck at 0%.
- [x] Step 10: saving a signature is offered for the picture just placed.
- [x] Step 11: with a keyboard, Home opens with the focus in search.
- [x] Step 12: in the apps, Compress PDF and text from PDF each took in their look-alike tool (`registry/merged.ts`); old ids keep working; the website is unchanged.
- [x] Step 9 wording, Arabic and English.
- [x] Steps 4 and 5 Home: tiles plus a scanner door and a recent line on the computer; jobs first on the phone.
- [x] Step 6 scanner review: pages first, one look for all pages shown on the real page, one large page on a phone.
- [x] The tests put off while the PC was loaded were run once it was quiet: `docs/quality-review/PENDING-TESTS.md` (Windows 147 passed, 0 failed; CI on Linux and Android green at `6a0e116`).
- [x] Part 3: a fresh reviewer repeated the eight jobs and tried to find faults; what it found and what was fixed is in `docs/quality-review/PART3.md`.
- [ ] Waiting for the owner: the checklist on the phone and the computer, and the decisions listed in PART3.md (PDF to Word and a rotated page, the black-and-white look on dark photos, the way out for a file over the limit, a few words).
- Not built, said plainly: a way out for a file over the size limit (none exists yet; no fake exit was added), and the three-step strip on the result screen.

## 1.0.3 (branch `apps-1.0.3-sign`)
The owner's notes on signing (2026-12-30): he could not delete one of several signatures, the date only came in Arabic, and there was no way back after the result.
- Undo, redo and Delete are always above the page, with an × on the selected item (Ctrl+Z / Ctrl+Y too). New items look for a free place instead of covering each other.
- The date: any day, five ways of writing it (Arabic, Arabic with 0-9, English, digits, Hijri), and its colour.
- From a result there is a way back, by a button, the arrow at the top or the phone's Back: the page editors keep what was placed, arranged or typed; a merge keeps its files. Leaving the page editor with work on it asks first.
- The Android tests keep the system log, because the app once closed during a test on 2026-12-30 and nothing said why.

## 1.0.2 (branch `apps-1.0.2-mirrors`)
On 2026-12-30 the owner installed the program and the "Office files" helper stayed at 0 bytes: the only server it was fetched from (LibreOffice's archive) was down (500/503). A helper file can now name more servers (`mirrors` in `packs.json`); a server that fails, breaks off or is silent for 30 seconds is left for the next one, and the download goes on from where it stopped. The checksum is the same for all. LibreOffice has its main download address as the second server; that address drops old versions in time, so it needs renewing with the pack.

## 1.0.1 (branch `apps-1.0.1`)
The owner asked for the five decisions left by the quality review to be carried out as recommended and released as 1.0.1 (2026-12-23). What was done and measured is in `docs/quality-review/PART3.md`: PDF to Word keeps the text of a turned page, the scanner's black and white in poor light, a way on for a file over the limit, one set of Arabic words, a one-line scanner tab. This release is also the first real test of updating from inside an installed program (1.0.0 to 1.0.1).

## Apps, stage 5: release (branch `apps-stage-5`)
The owner tried stage 4 on his phone and said to go on (2026-12-23). He asked for the project page and the program's page to tell only what the program is and does, not the plan.
- [x] One version for every app (`scripts/set-version.mjs`); the first release is 1.0.0.
- [x] `release.yml`: the tag `v1.2.3` builds Windows, Linux and Android, runs the checks, signs `SHA256SUMS.txt` and makes a DRAFT release; the owner publishes it. A branch `release-test-*` rehearses it without a release. A real release stops if the three secrets are missing.
- [x] README: the program and its features, Arabic and English, new pictures (`web/review/readme-shots.mjs`).
- [x] The program's page on the website (`/[lang]/download/`): the file for the visitor's device, install steps, features; a line on the website points to it. The apps show neither.
- [x] "Report a problem" opens an issue with the version and the system only.
- [x] `docs/PRIVACY.md` (also the public address the store asks for), `docs/RELEASE-GUIDE.md` (one page, Arabic: the keys, a new release, what to do when something goes wrong).
- [x] **Rozma 1.0.0 was published on 2026-12-23** from the tag `v1.0.0`: the environment `release` (the owner approves, `v*` tags only) holds the three keys; the owner approved the two signing steps and published the draft. Checked after publishing: `SHA256SUMS.txt` carries the project's signature, the APK is signed with the project's Android key, and the website's program page offers the five files.
- Not tried yet: an update from inside an installed program (it needs a 1.0.1), Google Play (the owner's account steps, `docs/ANDROID-STORE.md`; the `.aab` is in the release run's files for 14 days), applying to SignPath Foundation (`docs/SIGNING.md`).

## Apps, stage 4: Android (branch `apps-stage-4`)
Stage 3 was merged on 2026-12-23 (PR #19). No Android toolchain on the owner's PC: everything here was compiled and run on the emulator on GitHub (Android 16, `tests/apps/android.spec.ts`).
- [x] Back goes one page back; from the first page it leaves the app without closing it. (Before, back closed the app from any page.)
- [x] Files from "Share" and "Open with" (`Incoming.java`): copied into the app's cache, read by a token like the desktop's opened files; only another app's content addresses are accepted.
- [x] Home-screen shortcuts: Scan, Merge PDF, Compress PDF (`rozma://go/<page>`).
- [x] Printing (`RozmaPlugin.print`): the document is laid out in a WebView of its own, closed to the outside, and handed to the system print dialog, which also saves a PDF. Used by the invoice, Markdown and the scanner.
- [x] "Save somewhere else": the system's own picker, so no storage permission. The plain Save still goes to Documents/Rozma.
- [x] AI models download inside the app (`Models.java`, the desktop's `models.json`).
- [x] Long jobs (`JobService`): after four seconds a foreground service keeps the app alive, with progress and cancel in a notice. Leave for notices is asked the first time.
- [x] Out of memory is said plainly (`err.memory`), and the size limit follows the phone's memory (100, 250 or 500 MB).
- [x] Signed APK and AAB are built when the secrets `ANDROID_KEYSTORE` and `ANDROID_KEYSTORE_PASSWORD` exist (the owner adds them; the key is on his computer). No native libraries, so the 16 KB rule is met.
- [x] `docs/ANDROID-STORE.md`: listing in Arabic and English, data safety answers, Google Play's steps, installing outside the store.
- [x] Tablet, tablet on its side, folding phone and half a screen are pictured in every run (`android-*.png`); a tablet no longer shows the computer's words.
- Permissions now: camera (at the scanner), internet (a model, when asked for), notices and foreground service (long jobs). No storage permission.
- Not tried, said plainly: any real phone or tablet; the signed release build (no key in the secrets yet, and its WebView cannot be driven by the tests); the notice permission dialog itself (the tests grant it first); memory limits on a weak phone; Google Play's own checks.

## Apps, stage 3: desktop (branch `apps-stage-3`)
- [x] html-to-pdf, url-to-pdf, url-to-image run inside the app (`apps/desktop/local.mjs`): it answers the server version's own addresses, so the page did not change. A saved HTML page opens with the network shut.
- [x] Engine packs (`docs/ENGINE-PACKS.md`): all 21 server tools now run in the desktop app; on Windows all 17 engine tools passed on real files.
- The engines get no internet (a dead proxy), LibreOffice's own profile refuses outside pictures and links; a test feeds hostile documents. Once, in one of about ten runs of the engine tests on Windows, the app's window closed by itself in the middle (2026-12-20); not seen again, cause unknown: watch for it.
- [x] Desktop behaviour (`desk.mjs`, `main.mjs`): one program with several windows (Ctrl+N), Ctrl+O, zoom, remembered size, save dialog in the last folder, taskbar progress, files from "Open with" and the command line, whole folders in and results straight into a folder (never replacing a file), right-click actions in Windows as a switch in Settings (this user's registry only, removed with the app).
- [x] Pictures from the phone (`phone.mjs`): a QR code opens a page on the local network, with a random key, only while the window is open.
- [x] Temporary folders carry the program's number: an app that starts no longer clears the folders of one that is running.
- [x] The quality review (branch `apps-quality`) is merged into the stage; the owner approved it on 2026-12-23. The decisions he has not picked yet stay listed in `docs/quality-review/PART3.md`.
- [x] Updates (`update.mjs`): the app asks GitHub for the number of the latest release, once a day, with a name that is the same from every copy; a switch in Settings turns it off; nothing is downloaded or installed unasked. The Windows installer and the AppImage replace themselves; the portable file and the .deb show the download page. electron-updater was left out: it sends a per-install id with every check.
- [x] An update is installed only when the release's `SHA256SUMS.txt` carries the project's Ed25519 signature (public key in `update.mjs`; the private key is on the owner's computer, to become the secret `UPDATE_SIGNING_KEY` before the first release; `sign-release.mjs` signs). Found by the automated security review of the first version.
- [x] AI models (`models.mjs`): translation, background removal and enlarging download their model from inside the app (Hugging Face, pinned revisions, SHA-256), with a delete button in Settings. Before, the installed program said "in a coming version".
- [x] Signing research: `docs/SIGNING.md`. SignPath Foundation's conditions are met except two: nothing is released yet, and the project has no reputation. Apply after the first release.
- [x] Tool table with real desktop results: `docs/APPS-STAGE-0.md` (114 of 114 on the desktop; the Android column is stage 4's).
- [x] Clean machines (`.github/workflows/clean.yml`, `web/tests/clean/clean.mjs`; a commit that says [clean]): on fresh Windows Server 2022 and 2025 (the Windows 10 and 11 families) and Ubuntu 22.04 and 24.04: install, the tool tests behind a proxy that is not there, update to a higher version from a signed feed, uninstall with nothing left. It found and fixed: a 100 MB copy of the installer kept for an updater we do not use, left behind after uninstalling; the settings folder and helper programs left after uninstalling (now removed; an update keeps them); a helper process of the old AppImage staying after an update.
- Tests at the end (2026-12-23, commit `e571d27`): clean machines all four green; Linux 150 passed and the three Android parts green on GitHub (one sign-editor test failed once on Linux and passed on the re-run, unchanged); Windows on the owner's PC 150 passed, 16 of them only on a second go because the PC was loaded that night (the run took 39 minutes instead of 6, all 16 were timeouts); unit tests 256.
- Not tried, said plainly: a real Windows 10 or 11 desktop (the machines are the server editions of the same families); a real update from a published GitHub release (there is none yet; the feed was on the test machine); the SmartScreen warning itself; the .deb cannot update itself (it shows the download page).

## Apps, stage 2: scanner (merged 2026-12-20)
- Code: `web/src/lib/scan/`. Page finder `detect.ts`, flattening and looks `enhance.ts`, one long-lived worker (OpenCV 5 WASM, Apache-2.0, copied to `static/opencv`), pages kept in IndexedDB `office-lab-scan` as they are taken, export engines in `adapters/pdf/scan-pdf.ts` (no page cap).
- Finder on REAL phone frames (SmartDoc 2015, CC BY 4.0, half never used for tuning, 249 frames): page found well (overlap > 0.9) in 88.8%; it says "sure" in 89.2%, and is wrong in 0.5% of those. By desk: 100%, 98.3%, 100%, 97.6%, and 0% on the fifth (white desk buried under papers and cables), where it says "not sure". Repeat: `web/scripts/scan-bench.py`, then `SMARTDOC=<folder> npx vitest run scan-bench`.
- Finder on DRAWN photos (tilted, shadow, low light, dark table, white on white; 4 each): 20 of 20, furthest corner under 0.3% off. These only guard against breakage.
- 30 photos of 12 megapixels in one scan pass on Windows, Linux and the Android emulator (92 s there, 31 s on Linux). The emulator is not a mid-range phone: that check is the owner's.
- Physical scanners (WIA, SANE): not started; effort estimate first, as the roadmap asks.

## Done
- [x] Roadmap Stage 3 Part B (2026-12-18) — admin dashboard at /admin: one admin (Argon2id hash in ADMIN_PASSWORD_HASH, `python -m app.admin hash`), Caddy forward_auth on /admin, tools manager (edits site-config, homepage reads it live), banner/CTA/limits/auto-delete minutes, anonymous statistics, server health + clean now, error log; bilingual/RTL/phone. 119 server pytest, admin e2e 8/8 against the Docker stack (desktop + Pixel 7). Guide: deploy/DEPLOY.md
- [x] Roadmap Stage 2 (2026-12-18) — give a file first: homepage drop zone (drop/choose/Ctrl+V, several files), suggestions from the config's `accepts` lists ranked per file kind (lib/suggest.ts), hand-off to the tool in memory, "Take photo" on touch screens (capture=environment), batch already in place (guarded by batch.test.ts), saved logo/stamp/signature in IndexedDB (lib/assets.svelte.ts, SavedAssets panel in sign/edit PDF, image options, invoice)
- [x] Roadmap Stage 1 (2026-12-18) — compact homepage from `web/src/lib/site-config.json`: sticky header bar with search, one-row filters with counts, 56px cards with tooltips, 2/4/6/7/8-column grid up to 1800px, "Most used" row, bilingual search with Arabic spelling variants and "/". 1920x1080: 70 unique tools on the first screen (was 5); 375x812: 15 (was 1). Screenshots in docs/screenshots/stage-1 (`node web/scripts/home-shots.mjs`)
- [x] Roadmap Stage 3 Part A (2026-12-18) — server rules: auto-delete (≤ DELETE_AFTER_MIN after the job, timers + sweeper + start-up), job files in a tmpfs (never on disk/backups), run-time limits (size, files/job, jobs/IP/day, concurrency, heavy slots, timeout), job queue, wording + privacy page. 81 server pytest, 156 vitest, server e2e 14/14 against the Docker stack
- [x] Phase 6 (2026-10-12, owner asked) — audio/video, WhatsApp → PDF, background removal + upscaling, API keys; 114 tools (93 browser + 21 server); 156 vitest, 205 playwright on the Pages build, 114 against the Docker stack, 100 server pytest in the container
- [x] Phase 5 (2026-10-12) — SEO, PWA, tool chains, privacy/about, README screenshots; Lighthouse (local, mobile) home 94/100/100/100, tool page 94/100/100/100; 144 vitest + 179 playwright green
- [x] Phase 0 (2026-10-11) — scaffold, registry, worker runner, UI shell, CI + Pages. Pages: https://micro4tricks-ai.github.io/office-lab/
- [x] Phase 1 (2026-10-11) — 14 image tools, worker pool, 28 vitest + 49 playwright green
- [x] Phase 2 (2026-10-11) — 21 PDF tools incl. organize / sign / edit / forms; 33 vitest + 90 playwright green
- [x] Phase 3 + owner-requested extras (2026-10-11) — 73 tools in total; 116 vitest + 144 playwright green
- [x] Document translation (2026-10-12) — on-device (Chrome Translator API, else OPUS-MT en↔ar in a worker), optional Claude on the server; 101 tools
- [x] After Phase 4 (2026-10-12, owner's requests) — wider layout on big screens; OCR clean-up (phone photo 36% → 96% right); 9 tools from a PDF24 review → 100 tools (80 browser + 20 server)
- [x] Phase 4 (2026-10-12) — server version: 18 server tools (91 in total); 121 vitest, 79 server pytest (28 tool tests in the container), Playwright 152 green against the Docker stack and 140 on the Pages build

## Phase 0 checklist
- [x] repo layout, CLAUDE.md, LICENSE (AGPL-3.0), README, docs/BUILD_PROMPT.md
- [x] SvelteKit static, ar/en switch (dir flips), dark/light, responsive 360px → desktop
- [x] home: search + category grid from the registry (1 dummy tool: `txt-to-html`)
- [x] drop zone / file picker, progress bar, result list, download one / all as ZIP
- [x] ci.yml + pages.yml (actions pinned by SHA) — both green on GitHub; live site smoke-tested (convert + download)
- [x] tests: 6 vitest, 18 playwright (desktop + mobile, incl. axe a11y); Lighthouse a11y 100 on ar/, en/, tool page

## Phase 1 checklist
- [x] image formats: JPG/PNG/WebP/AVIF/GIF/BMP/TIFF/SVG/ICO/HEIC/JXL → JPG/PNG/WebP/AVIF/ICO/PDF (+ HEIC→JPG page)
- [x] compress  - [x] resize (px/%/target KB)  - [x] crop + rotate  - [x] strip EXIF/GPS (lossless)
- [x] watermark (Arabic text / logo, tiled)  - [x] favicon pack  - [x] image → SVG
- [x] 20-image batch, Pixel 7 profile at 4× CPU throttling: 0.5–0.7 s, longest main-thread task < 100 ms
- [x] first-load JS 124 KB (home), 134 KB (tool page); codecs lazy, in the worker only

## Phase 2 checklist
- [x] merge (reorderable), split (ranges / every N / each page), extract, delete, rotate
- [x] organize: thumbnail grid, drag to reorder, rotate, delete (buttons too, for touch/keyboard)
- [x] crop margins (crop box, mm)
- [x] page numbers (6 positions, 4 formats incl. «صفحة ١ من ٣», Arabic-Indic digits, start, skip cover)
- [x] watermark (text any language or image; centre or tiled; opacity, angle, pages)
- [x] sign (draw / type in Ruqaa or Script / image / today's date; drag, keys, "every page")
- [x] add text or images (same placement editor)
- [x] fill + flatten forms (Arabic values drawn as shaped images when flattening)
- [x] edit or wipe metadata
- [x] images → PDF (order, A4/Letter/fit, orientation, margins) · PDF → JPG/PNG/WebP (72/150/300 DPI, pages)
- [x] extract embedded images · PDF → TXT
- [x] basic compress (re-encode/shrink JPEG photos; never bigger) · compare two PDFs (HTML text diff)
- [x] protect (AES-256) / unlock with a known password — in the browser, no qpdf needed
- [x] 200-page PDF + 3 pages merged in ~0.3 s, no main-thread long tasks

## Phase 3 checklist
- [x] Markdown → PDF studio: live preview, per-paragraph direction, Arabic fonts (Cairo/Amiri/Noto Naskh), tables, code, KaTeX, Mermaid; TOC, header/footer, page numbers (Arabic-Indic option); templates simple / report (cover) / CV / letter; Paged.js + print
- [x] Markdown → HTML (single file) and → DOCX (headings, lists, tables, code, RTL)
- [x] DOCX → HTML / Markdown (mammoth + turndown on a domino DOM), images inline or as files
- [x] Data: XLSX/XLS/ODS/CSV/JSON → CSV/JSON/HTML/MD/SQL/XLSX; JSON ↔ YAML ↔ XML ↔ TOML
- [x] OCR images and scanned PDFs (≤20 pages): text or searchable PDF; Arabic fixture 100% characters right
- [x] Arabic MD prints a correct RTL PDF (checked by rendering Chromium's PDF)

## Extras the owner asked for (2026-10-11)
- [x] Arabic office tools: tafqeet (amount in words, EGP/SAR/AED/KWD/USD/EUR), Hijri ↔ Gregorian, Arabic text clean-up, VAT calculator
- [x] QR maker (text/Wi-Fi/contact, Arabic as UTF-8) + QR reader, barcode maker, create/extract ZIP, batch rename
- [x] PDF: black & white, 2/4 per sheet, booklet (Arabic binding), blank pages, header/footer text
- [x] Spreadsheets: merge, split, remove duplicates, clean, contacts Excel ↔ vCard

## Phase 4 checklist
- [x] FastAPI `server/`: GET /api/health, GET /api/capabilities (only tools whose programs exist), POST /api/convert/{tool} (multipart, synchronous)
- [x] Office → PDF (Word/Excel/PowerPoint/ODF/RTF), HTML → PDF, URL → PDF / screenshot, PDF → PDF/A via Gotenberg 8.37
- [x] PDF → Word (pdf2docx), strong compress (Ghostscript levels + target size), repair (qpdf → gs), OCRmyPDF ara+eng
- [x] ebooks (calibre: EPUB/AZW3/MOBI/FB2/DOCX/PDF/TXT), pandoc (MD/DOCX/ODT/EPUB/HTML/LaTeX/RST)
- [x] one-click Markdown → PDF: the studio sends its paged document + fonts to Gotenberg's Chromium (same CSS as the browser)
- [x] limits: MAX_MB, per-job temp dir removed after the response, sweeper (RETENTION_MIN), per-tool timeouts, slots = CPU count, slowapi per IP, non-root, read-only root fs, zip-bomb guard, no file names/contents in logs
- [x] Caddy: static site + /api proxy; CSP, COOP/COEP, CORP, HSTS, nosniff; body cap
- [x] `docker compose -f deploy/docker-compose.yml up -d` → http://localhost with all tools; `docker compose config` valid
- [x] `deploy/HOSTINGER.md` (Arabic) + `deploy/install-vps.sh` (shellcheck clean; not yet run on a real VPS)

## Phase 5 checklist
- [x] SEO: canonical + hreflang (ar/en/x-default), Open Graph + Twitter card, JSON-LD (WebSite, WebApplication + BreadcrumbList) on every prerendered page; sitemap.xml + robots.txt routes
- [x] OG pictures per category + home (static/og, `scripts/make-images.mjs`), PWA icons
- [x] docs/FORMATS.md generated from the registry (`formats.test.ts`, UPDATE_FORMATS=1)
- [x] PWA: manifest (shortcuts, share_target), service worker, install button, offline for browser tools, "all tools offline" (~55 MB)
- [x] Web Share Target → /share/ → tools (or a chain) that take the files
- [x] Tool chains (/pipelines/): 5 ready-made, build your own, saved in the browser (no files, no passwords)
- [x] Privacy + About pages, footer links; privacy badge already on every browser tool
- [x] README with screenshots (`scripts/screenshots.mjs`)

## Phase 6 checklist
- [x] Audio/video in the browser (Mediabunny + WebCodecs, MPL-2.0): to MP4/WebM, compress, extract audio, convert audio (WhatsApp OPUS too), trim, mute, rotate, video → GIF (gifenc); MP3/AAC WASM encoders only when the browser lacks them
- [x] Server `media-convert` (FFmpeg): big files + AVI/WMV/FLV/3GP/AMR/WMA; demuxer + protocol whitelists (no playlists)
- [x] WhatsApp chat → PDF: Android/iPhone, Arabic/English exports, TXT or ZIP with photos; bubbles, day separators, page numbers; searchable text layer
- [x] Background removal: MODNet (people, 7 MB, ~5 s CPU); BiRefNet lite (anything, 115 MB) only with WebGPU
- [x] Upscale ×2/×4: Real-ESRGAN general x4v3 (4.9 MB, ONNX verified against the official weights), tiled, ≤ 1000 px input
- [x] API keys (`API_KEYS` hashes, `KEY_RATE_LIMIT`, `python -m app.keys new`), `/[lang]/api/` page from the registry
- [x] Fix found on the way: invisible text layers (OCR + chat PDFs) embedded WOFF, which Acrobat/MuPDF can't read → converted to TrueType
- [ ] Accounts and payments: the commercial phase, to be planned separately (spec §6)

## Owner requests after Phase 4 (2026-10-12)
- [x] Layout fills big screens (container 106rem, fluid gutters, root font 16→18px)
- [x] OCR: background normalisation + deskew + upscaling small images, Tesseract PSM 6 by default (columns option = PSM 3); text shown on the page with Copy; phone-photo fixture ≥90% (got 96%)
- [x] From the PDF24 list: redact, letterhead/overlay, page size, split in half, flatten, scanned-document look for images → PDF, invoice maker (ZATCA QR), password generator, convert anything to PDF (server), PDF to Excel (server)
- Skipped on purpose (low value or covered already): photo collage, cards, job application, e-invoice XML (needs a per-country standard), PDF/A & signature validation, viewer preferences, bookmarks editor, PDF → PowerPoint

## Translation (owner chose: free by default + optional Claude)
- LibreTranslate was tried and dropped: ar→en returned "♪." and auto-detect mislabels batches.
- Free: Chrome's built-in Translator (desktop Chrome; availability/create wrapped in timeouts — headless Chromium hangs) → fallback OPUS-MT (Xenova q8 ONNX, Apache-2.0) via transformers.js in `translate/mt.worker.ts`. Models (~240 MB) pinned + SHA-256 in `web/scripts/models.json`, fetched by `scripts/fetch-models.mjs` before dev/build, cached in CI; ONNX runtime self-hosted in static/ort.
- Fixes for the small model: currency codes spelled out first, reversed digit groups ("750 4") put back.
- Documents are rewritten in the browser (`translate/docs.ts`): Word paragraphs (+ bidi/rtl/bidiVisual in schema order), slides (rtl/algn), Excel shared/inline/str cells (+ rightToLeft), TXT/MD/SRT line-wise. PDF: server pdf-to-word first.
- Pro: `server/app/translate.py` in its own `translate` container (internal + egress), key only there, daily character budget, text never logged.

## Decisions / defaults used
- Stage 3 B (2026-12-18): login limits went through 6 rounds of the automated security review; final: per-IP attempts reserved atomically before checking (5/15 min, IPv6 per /64), Argon2 in a 2-thread pool, one check per IP at a time, past 50 failures overall each check holds its pool turn 1 s (~2 guesses/s total) — the owner is queued, never refused. Sessions: sha256(token + current hash) in SQLite, so a new password ends old sessions. Device statistics accepted only for ids in server/app/known_tools.json (kept in step by site-config.test.ts). Admin e2e: `E2E_URL=http://localhost/ E2E_ADMIN_PASSWORD=… npx playwright test admin.spec.ts` with the stack started with ADMIN_PASSWORD_HASH (quote it in shell env files: `$` expands) and COOKIE_SECURE=0.
- Stage 2 (2026-12-18): suggestions exclude widgets, server tools without a server, one-file editors for several files, and merge-style tools without enough files. Unknown kinds always show the message (the '*' tools — ZIP, rename — are listed under it). Camera button shows on (pointer: coarse) and (hover: none) only; real-device check on Android Chrome / iPhone Safari is the owner's (emulated in e2e). Saved assets: images ≤ 5 MB, IndexedDB db `office-lab`, store `assets`, keys logo/stamp/signature.
- Stage 1 (2026-12-18): tools.ts stays the source for what a tool does and its page; site-config.json is how the homepage presents them (names/descs copied from the registry, then edited there). `site-config.test.ts` keeps them in step (UPDATE_SITE_CONFIG=1 adds new tools, keeps edits). Search haystack also includes registry keywords + formats (not shown). The hero's tool-chains link lives in the footer only. Header search on every page sends you to the homepage as you type (`goto(home, { reset: false })` — Kit 3 has no keepFocus).
- Stage 3 A (2026-12-18): owner chose "delete at once after download, 10 minutes at the latest" (not a literal 10-minute hold). Limits = env defaults (config.py) overlaid by saved values (limits.py ← SQLite kv on /data); MAX_MB is also the ceiling (Caddy's BODY_MAX). Daily IP count = HMAC(secret, ip), today+yesterday only; API keys exempt. Queue: CONCURRENCY 2 / HEAVY_CONCURRENCY 1 (was CPU count) — e2e against the stack can time out when desktop+mobile send heavy jobs at once; rerun. uvicorn access log off (it held IPs). Translation (the 22nd server tool) is text-only in its own container: no files on disk, keeps its own rate + daily character budget.
- Phase 6: video stays in the browser up to 500 MB (bytes in memory); WebCodecs codecs vary by browser → error `codec` points to Chrome/Edge or the server tool. MP4 prefers H.264 (plays everywhere).
- ffmpeg.wasm not used: its core is GPL and 30 MB; Mediabunny uses the browser's own encoders.
- Swin2SR tried for upscaling and dropped: ~50 s for a 125 px image on the CPU; Real-ESRGAN compact takes ~3 s.
- BiRefNet on WASM ran > 4 minutes: refused without WebGPU (`err.gpu`) instead of hanging; headless browsers have no WebGPU, so it isn't covered by e2e.
- Models now ~370 MB in static/models (Pages limit 1 GB). The SW never caches models; the browser's HTTP/transformers cache does.
- Chat PDFs: pages drawn on canvas (JPEG, ~150 KB/page) + invisible Amiri text, digits as ASCII (readers reverse Arabic-Indic digits in RTL runs).
- Phase 5: `PUBLIC_SITE_ORIGIN` (Pages: github.io origin in ci/pages.yml; VPS: SITE_ORIGIN in .env, filled by install-vps.sh) gives absolute URLs. `__BASE_PATH__` define: Kit 3 has no `base` in $app/paths and SSR paths are relative.
- Service worker in `src/service-worker/` (Kit 3 wants its own tsconfig; `npm run check` also runs tsc on it). Imports `$app/manifest`, `$app/env`, `$app/service-worker`. Pages network-first; `_app/immutable` + static engine files cache-first on first use; `ignoreVary` (preview sends Vary: Origin); 404.html kept even when served with status 404. Kit's manifest leaves out worker chunks → prerendered `offline-files.json` lists them. API and models/ are never touched.
- First visit saves only the shell (~1 MB); everything else on use, or all at once on request / for the installed app — not 55 MB for every visitor.
- Small CSS inlined (`inlineStyleThreshold: 8192`): a tool page linked 16 stylesheets (tool page performance 89 → 94).
- Lighthouse 12 dropped the PWA category: "installable" is checked by the manifest e2e test instead.
- Name: **Rozma** / «روزمة» since 2026-12-20 (before: Office Lab / «المعمل», and Hawwil). Repo `micro4tricks-ai/office-lab`, local `E:\Projects\office-lab` (a USB drive that can drop out when a build and tests run on it together).
- SvelteKit **3** (what `sv create` installs now): config in `web/vite.config.ts`, `#lib/...` imports with file extensions.
- `/` redirects to `/ar/` (or `/en/` if chosen before, saved in localStorage). `trailingSlash: 'always'` for Pages.
- `<html lang dir>` set at prerender in `hooks.server.ts`; theme set client-side (no inline script → CSP-friendly).
- API URL injected at build via Vite `define` (`__API_URL__` from `PUBLIC_API_URL`), not `$env`, so no `.env` file is needed.
- Engines: `adapters/index.ts` `engines` map is imported ONLY by the worker. The registry's `load` is `inWorker(engine)` (`workers/proxy.ts`), so the page never bundles a codec.
- One engine can serve several tools through `Tool.params` (fixed options), e.g. all `convert-to-*` use `image-convert`.
- Options can be conditional (`when`), and `type: 'image'` takes a second file (watermark logo).
- SVG input is rasterised on the main thread (`workers/prepare.ts`, longest side ≥ 1024) — workers have no DOM.
- Codecs: `@jsquash/*` (mozjpeg, webp, avif, png+oxipng, jxl decode), `libheif-js` (HEIC, LGPL-3.0), `utif2` (TIFF), `@cantoo/pdf-lib`.
- Vectorize uses `imagetracerjs` (Unlicense), NOT potrace: `esm-potrace-wasm` is GPL-2.0-only → incompatible with AGPL-3.0 and with a future commercial licence.
- Resize by pixels fits inside the box and never enlarges (with "keep ratio" on). Compress never returns a bigger file (keeps the original, with a note).
- Crop is by aspect ratio (centred), not a drag-to-select cropper — a visual cropper can come with Phase 5 polish.
- Image → PDF combines all chosen images into one PDF (order, page size, margins) — moved to the PDF tools in Phase 2.
- Image fixtures are generated by `web/tests/fixtures/images/make_fixtures.py` (Pillow + pillow-heif + pillow-jxl-plugin).
- Font: Cairo (variable) self-hosted from `@fontsource-variable/cairo`; the watermark worker loads it via `FontFace`.
- Lighthouse run locally with Edge (Chrome isn't installed on this PC).

- PDF: `@cantoo/pdf-lib` writes (and encrypts/decrypts — so protect/unlock stay in the browser; qpdf-wasm dropped). Unlock copies pages into a fresh document because the fork re-encrypts a decrypted one on save.
- pdf.js runs inside our worker as its own "fake worker", with `CanvasFactory`/`FilterFactory` built on OffscreenCanvas, `useWorkerFetch: false` and a `{ fonts }` ownerDocument (its defaults touch `document`). Its cmaps/fonts/wasm are copied to `static/pdfjs/` by `scripts/copy-assets.mjs` (git-ignored, runs before dev/build).
- pdf-lib cannot shape Arabic, so every text we draw (page numbers, watermarks, signatures, flattened form values) is rendered by the browser to PNG first. Its standard font silently turns Arabic into "?", so form values are checked against Latin-1 explicitly.
- Placement is done in the page's visual frame (`adapters/pdf/place.ts`), so /Rotate'd pages get upright stamps.
- Tool options: `combine` (several files → one job, reorderable), `editor` ('organize' | 'place' | 'form'), required/secret text fields. Editors call engines through the same worker pool (`pdf-thumbs`, `pdf-forms` action=fields).
- Unexpected errors log `[office-lab] <tool>: <stack>` to the console (worker sends the stack).
- Signature fonts: Aref Ruqaa + Dancing Script (OFL, @fontsource), loaded only when the editor opens.
- Page parsing: "1-3, 5, 8-", Arabic digits/comma ok; a range end past the last page is clamped, a single page past it is an error.

- Phase 3: SheetJS CE from cdn.sheetjs.com tarball (0.20.3). Arabic CSV in Windows-1256 is detected; CSV out gets a BOM; leading zeros (phones) survive. CSV output defuses formula injection; SQL has a MySQL dialect (backslash escaping).
- Every ZIP download goes through `safeEntryName` (zip-slip guard); extract-zip caps 5000 entries / 1 GB unpacked.
- OCR: tesseract.js v7 + `best_int` ara/eng models from npm (about as small as tessdata_fast, more accurate); all core builds copied (v7 also uses relaxedsimd). Searchable PDF = original page + invisible Amiri text layer with shaping features off (shaped glyphs extract as garbage); fonts embedded whole (fontkit's subsetter fails on these WOFFs).
- The runner passes the UI language as `uiLang` (never `lang`: it overwrote the OCR option of that name). A unit test keeps options from using it.
- Paged.js and Tesseract are self-hosted by `scripts/copy-assets.mjs`, which also runs before `svelte-check` (asset() paths are typed from static/).
- Widgets (`Tool.widget`): tools with their own page and no file runner (Markdown studio, tafqeet, Hijri, Arabic text, VAT, QR, barcode).
- Known low-risk audit items: `argparse`→`sprintf-js` (mammoth's CLI only, not bundled) and KaTeX prototype-pollution note (needs an existing pollution; we render the user's own text with trust off).

- Phase 4: Debian trixie image (Python 3.13, the distro's; the spec said 3.12 — no difference for us). pandoc from the upstream .deb: Debian's build keeps data files outside the binary and `--sandbox` can't reach them.
- Server tool ids = web registry ids (`web/src/lib/registry/server-tools.ts`); `tests/unit/server-tools.test.ts` parses `server/app/tools/*.py` to keep ids and option names in step.
- `PUBLIC_API_URL`: '' = no server, 'self' = same site (Docker build), or an origin. Pages reads the repo variable `PUBLIC_API_URL` (empty today).
- SSRF: Gotenberg runs with `--chromium-deny-private-ips --libreoffice-deny-private-ips`, webhooks and downloadFrom off; the API refuses private/internal hosts (incl. 0x7f.1-style IPv4) first. Gotenberg 8.37 also keeps each request inside its own /tmp folder. Hostile HTML/EPUB/LaTeX/MD fixtures are in the tool tests.
- calibre PDF input runs with header/footer detection off (it crashes on short PDFs). Calibre/Chromium PDFs extract lam-alef as «األ» in some readers (ligature ToUnicode); the page itself renders right.
- No ACME email in the Caddyfile (Let's Encrypt stopped expiry emails in 2025).
- CSP keeps 'unsafe-inline' for scripts (SvelteKit start-up script, Markdown preview iframe) — connect-src 'self' is what stops files leaving.

## Next step (exact)
- **Since 2026-12-20 the plan is `office-lab-apps-roadmap.md`** (Windows, Linux, Android apps; no VPS). Stages 0 to 2 are merged; stage 3 (desktop) is on `apps-stage-3`: left are updates through GitHub Releases, signing research, the tool table with real results, and install/uninstall on clean machines. Stage 0 results in `docs/APPS-STAGE-0.md`. Build: `APP=1 npm run build` → `web/build-app`; tests inside the apps: `npx playwright test -c playwright.apps.config.ts`; Linux + Android: `.github/workflows/apps.yml`.
- The roadmap's three stages are done. Next: the owner's OK on Part B (PR), then hosting the server version (deploy/DEPLOY.md) — and the roadmap's "Later ideas" only when the owner asks.
- Planned work is done except accounts/payments (commercial phase, needs its own plan with the owner).
- Pages has no custom domain: Search Console wants robots.txt at the domain root, so submit sitemap.xml by hand (or move to the VPS domain).
- Hosting the server version is the owner's call (Hostinger KVM 2+, guide in deploy/HOSTINGER.md). Docker Desktop is installed on this PC.
