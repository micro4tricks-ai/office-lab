# office-lab (المعمل) — Improvement Roadmap

This file is the single source of truth for the improvement work on this repository.
Read it fully at the start of every session, then continue from the first unchecked item in "Progress".

## Project context

- "office-lab" (المعمل) is a free, open-source (AGPL-3.0), bilingual file-tools site: Arabic (RTL) and English.
- Live site: https://micro4tricks-ai.github.io/office-lab/ar/
- It has 114 tools. 92 run in the browser on the user's device. 22 need the server version.
- Purpose: a free public service with no ads, no subscriptions and no stored user data. It also promotes the owner's ERP business.
- The owner is not a programmer. Explain what you did in plain language, and fill in technical gaps he may not think to ask about (security, performance, accessibility, mobile).

## Rules for every stage

1. Before changing anything, read the repository and summarize its structure and what already exists.
2. Do NOT change any tool's processing logic unless a step says so.
3. Do NOT change or break any existing URL.
4. Everything must work in both Arabic and English, with correct RTL layout.
5. Keyboard navigation and visible focus states must work on everything you add.
6. Work one stage at a time, in order. Do not start the next stage until the owner confirms the current one.
7. Commit each numbered step separately with a clear message.
8. After each step, tick it in "Progress" at the bottom of this file and commit that change too.
9. Never put secrets, passwords or keys in the repository.
10. If something in this file conflicts with what you find in the code, stop and ask before proceeding.

---

## Stage 1 — Compact homepage

**Problem, measured at 1920x1080:** the hero takes 583px, each tool card is 274px tall, only 5 of 114 tools are visible on the first screen, and the page is 8700px long.

### Steps

1. **Central config.** Create one file (for example `src/lib/site-config.json`) that holds, per tool: `id`, `enabled`, `order`, `featured`, `category`, name and description in `ar` and `en`, and `runsOn` (`"device"` or `"server"`). Add site-level settings: an announcement banner (text ar/en, link, enabled) and a business CTA (text ar/en, link, enabled). The homepage must render from this file only.

2. **Compact header.** Replace the hero with a single sticky bar: logo, search box, language switch, theme switch. Remove the large title and tagline. Put the category filters in one row directly under it, horizontally scrollable on small screens, each showing its tool count. Total height of bar plus filters: 130px or less on desktop.

3. **Compact cards.** Each card shows icon and tool name only, about 56px tall. Move the description to a tooltip on hover and focus, and keep it on the tool's own page. Remove the "works on your device" badge from cards. Show a small server icon only on tools where `runsOn` is `"server"`.

4. **Grid.** Responsive columns: 2 on phones, 4 on tablets, 6 at 1280px, 7 to 8 at 1920px and wider. Let the content area use up to about 1800px width.

5. **"Most used" row.** Above the categories, show the tools marked `featured` in the config (8 tools).

6. **Search.** Filter instantly as the user types. Match Arabic and English names and descriptions. Ignore Arabic diacritics and alef, ya and ta-marbuta variants. Pressing `/` focuses the search box.

### Acceptance criteria

- At 1920x1080, at least 50 tools are fully visible without scrolling.
- At 375px wide, at least 10 tools are visible without scrolling.
- Arabic and English pages both work, and RTL layout is correct.
- All 114 tool URLs still open.
- Build passes.
- Provide before and after screenshots at 1920x1080 and 375x812.

---

## Stage 2 — Drop a file, get suggestions, mobile camera

**Goal:** the user gives a file first, and the site suggests what to do with it. Do not change tool logic.

### Steps

1. **Drop zone.** Add one compact drop area at the top of the homepage, under the header bar, about 90px tall on desktop: "Drop a file here, or choose a file". It must also accept pasted images and files (Ctrl+V) and multiple files at once.

2. **Smart suggestions.** When files are given, detect type by extension and MIME, then show only the tools that accept that type, most relevant first. Add an `accepts` list of file types to each tool in the site config and use it for matching. Examples:
   - One PDF: compress, split, sign, to Word, OCR.
   - Several PDFs: merge first.
   - Several images: images to PDF first.
   - Excel: to PDF, to CSV, clean data.

3. **Hand-off.** Clicking a suggested tool opens that tool with the files already loaded, so the user never selects the same file twice. Keep files in memory only. Do not upload anything during this step.

4. **Mobile camera.** On phones, add a "Take photo" button next to the drop zone that opens the rear camera (file input with `capture="environment"`) and feeds the photo into the same suggestion flow, with "Scan to PDF" and "Extract text" shown first.

5. **Batch.** For tools that convert one file to one file, allow many files in one run and offer the results as a single ZIP download.

6. **Remembered assets.** Let the user save a company logo, stamp and signature once, stored in the browser only (IndexedDB), and reuse them in the sign, watermark, letterhead and invoice tools. Add a clear "delete saved assets" button.

### Acceptance criteria

- Dropping a PDF, an image, an Excel file and a mixed set each shows sensible suggestions.
- The chosen tool opens with the files preloaded.
- The camera button works on Android Chrome and iPhone Safari.
- Unknown file types show a clear message, not an empty list.
- Everything works in Arabic and English.
- Build passes.

---

## Stage 3 — Server rules and admin dashboard

**Before adding anything:** read how the existing "server version" and API are built, and report what is already there. Reuse it. Do not start a second backend. The static site must keep working without the server; in that case server tools simply show as unavailable.

### Part A — Server rules for the 22 server tools

1. **Auto-delete.** Every uploaded and generated file is deleted automatically 10 minutes after the job finishes, by a scheduled cleanup, plus a cleanup on server start. Files must never be written to logs or backups. Make the minutes value configurable.

2. **Limits, all configurable:** maximum file size, maximum files per job, maximum jobs per IP per day, maximum concurrent jobs, per-job timeout. Return clear Arabic and English messages when a limit is hit.

3. **Job queue.** Heavy tools (OCR, FFmpeg, LibreOffice, upscaling) must not be able to overload the machine. It will share a server with another application.

4. **Wording.** Replace "without uploading anywhere" on the site. Device tools say "runs on your device". Server tools say "file is deleted automatically after 10 minutes". Update the privacy page to match exactly what the code does.

### Part B — Admin dashboard at `/admin`

1. **Login.** Single admin. Password stored as a strong hash and set through an environment variable. No public registration. Rate-limit login attempts. Secure, HTTP-only session cookie.

2. **Tools manager.** Enable or disable each tool, drag to reorder, mark as featured, change category, edit Arabic and English name and description. This edits the same site-config structure created in Stage 1. The homepage reads it from the API and falls back to the bundled file if the API is unreachable.

3. **Site settings.** Announcement banner, business CTA text and link, the limits from Part A, and the auto-delete minutes.

4. **Statistics.** No personal data and no file names. Show runs per tool per day, success and failure counts, average processing time, device versus server usage, and top searches that returned no result.

5. **Server health.** Disk used by temporary files, queue length, last cleanup time, and a "clean now" button.

6. **Error log.** Tool, time and error type only. Never file contents or file names.

7. **Dashboard UI.** Bilingual, RTL-correct, and usable on a phone.

### Acceptance criteria

- A test proves a file is gone from disk after the configured time.
- A test proves limits are enforced per IP.
- Disabling a tool in the dashboard removes it from the homepage without a rebuild.
- `/admin` is unreachable without login.
- No secrets in the repository.
- Provide a short deployment guide: environment variables, how to run it with Docker next to another app on the same VPS, and how to put it behind HTTPS.

---

## Later ideas (do not start without the owner's request)

- Saudi business documents next to the existing invoice maker: quotation, receipt voucher, payment voucher, official letter on company letterhead, salary certificate.
- Table from an image to Excel.
- Resize photos and files to the sizes government platforms require.
- Share a file through a temporary link that expires.
- One quiet line after a tool finishes: "Want this automated in your company?" linking to the ERP page (uses the business CTA from the site config).

---

## Progress

Tick each item when it is done and committed.

### Stage 1
- [ ] 1. Central config
- [ ] 2. Compact header
- [ ] 3. Compact cards
- [ ] 4. Grid
- [ ] 5. "Most used" row
- [ ] 6. Search
- [ ] Acceptance criteria met and screenshots provided

### Stage 2
- [ ] 1. Drop zone
- [ ] 2. Smart suggestions
- [ ] 3. Hand-off
- [ ] 4. Mobile camera
- [ ] 5. Batch
- [ ] 6. Remembered assets
- [ ] Acceptance criteria met

### Stage 3
- [x] A1. Auto-delete
- [x] A2. Limits
- [x] A3. Job queue
- [x] A4. Wording and privacy page
- [ ] B1. Login
- [ ] B2. Tools manager
- [ ] B3. Site settings
- [ ] B4. Statistics
- [ ] B5. Server health
- [ ] B6. Error log
- [ ] B7. Dashboard UI
- [ ] Acceptance criteria met and deployment guide provided
