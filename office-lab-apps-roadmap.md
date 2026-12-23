# Office Lab (المعمل): turn the website into standalone apps

Save this whole file in the repository root as `office-lab-apps-roadmap.md`, commit it, then start with Stage 0 only.
At the start of every later session: read `CLAUDE.md`, `docs/PROGRESS.md` and this file, then continue from the first unchecked item in "Progress".

> **Owner's decision, 2026-12-20:** the work is on the apps only. The website is no longer developed or promoted; it stays online as it is until the owner says otherwise. Where this file mentions the website (for example the download page in Stage 5), ask the owner first.

## Goal

Today Office Lab is a website with 114 tools: 92 run on the user's device, 22 need a server. I want real apps that stand on their own:

- **Windows** app
- **Linux** app
- **Android** app, for phones and tablets

The apps must work fully offline, with no VPS and no account. They are 100% free and open source (AGPL-3.0): no ads, no subscriptions, no paid features, nothing sold.

The apps also get two big upgrades: a far better UI/UX, and a professional camera scanner that produces PDFs.

The website stays online and keeps working. It shares the same code and becomes the download page for the apps. Hosting the server version on a VPS is no longer the plan; do not delete that code, just do not depend on it.

## About me

I am not a programmer. Write every message to me in simple Arabic, with commands and file names on their own lines. Fill in technical gaps I would not think to ask about. When something needs my action (an account, a payment, a key, a test on a real phone), give me numbered steps.

## Rules

1. One stage at a time. Stop after each stage, show me the result, and wait for my approval.
2. One shared codebase. The apps reuse `web/` (SvelteKit, registry, adapters, workers, i18n). Do not fork or copy the UI per platform.
3. Platform code sits behind one small interface (for example `web/src/lib/platform/`): open file, save file, share, print, camera, run local engine, check for updates. Versions: web, desktop, Android.
4. Do not change how an existing tool processes files unless a step says so. Do not break any existing website URL.
5. Arabic (RTL) and English both work everywhere. All strings go in `i18n/ar.json` and `i18n/en.json`.
6. User files never leave the device. No analytics and no tracking. The only network use is: app updates, optional downloads the user starts, and tools that open a URL the user typed.
7. Check every new library's license against AGPL-3.0 before adding it, and list them all on a "Licenses" screen in the app.
8. Never commit keys, passwords or signing files. Use GitHub Actions secrets.
9. Verify current versions and store requirements in official documentation. Do not rely on memory.
10. Run the tests before saying something works. If you could not test something (for example on a real phone), say so clearly.
11. If this file conflicts with the code, stop and ask me.

## Technical direction

Use these unless Stage 0 proves one wrong. In that case show me the evidence and your alternative before changing it.

- **Desktop: Electron.** The tools depend on Chromium features (WebCodecs, WebGPU, OffscreenCanvas). Electron ships the same Chromium on Windows and Linux. Tauri makes smaller installers, but on Linux it uses WebKitGTK, where these features may differ or be missing.
- **Android: Capacitor**, loading the same web build, with native plugins where needed.
- **Scanner: shared web code** (OpenCV compiled to WASM, in a worker), so it works in all apps and on the website. Do not depend on Google ML Kit: it is closed source and needs Google Play services.
- **Large AI models (about 370 MB) are not bundled.** Download each on first use, with its size shown, progress, cancel, SHA-256 check and a delete button. Arabic and English OCR data are bundled, so OCR works offline from the first launch.

---

## Stage 0: Audit and proof of concept

1. Read the repository and summarize what exists and what can be reused. Note that the site is already an installable PWA with offline support and a Share target.
2. Build the smallest possible shell for Windows, Linux and Android that opens the current UI from local files.
3. In each shell, test one tool of each kind: merge PDF, compress image, OCR an Arabic image, MP4 conversion (H.264 encoding), background removal, translation, and saving a file.
   Watch for: the base path, the service worker (disable it inside the apps), worker and WASM loading, the content security policy, memory limits on Android, and the Chrome built-in translator, which may not exist in the apps.
4. Give me a table of all 114 tools by platform: works now, needs work, or not possible offline, with the reason.
5. Report the real installer size per platform.

**Done when:** the three shells open, the test results are real, and I approved the direction.

---

## Stage 1: New design, led by Fable

Use the **Claude Fable** model for this stage. Run the design work in a subagent with `model: fable`. If it is not available in my session, stop and tell me how to switch. Do not silently use another model.

Give Fable: this file, screenshots of the current pages at all the sizes below, the existing design tokens in `web/src/lib/styles/global.css`, and the list of tools and categories. Use one design skill if installed (`frontend-design`), not several.

### Design brief for Fable

1. **Purpose:** a busy office employee opens the app, finishes a file job in seconds, and leaves. Many users are not technical.
2. **It must feel like an app, not a website in a window.** No website footer, no marketing text, no long descriptions.
3. **Dense but calm.** Keep the achievement of the current homepage: at 1920x1080, at least 50 tools visible without scrolling.
4. **Arabic is designed first,** not mirrored afterwards. Check icons with direction, numbers, and mixed Arabic and English text.
5. **Own identity:** one clear visual idea for "المعمل", a consistent icon set, light and dark themes. Avoid generic AI-looking design: purple gradients, glass cards, emoji as icons.
6. **The main screens:** Home, tool page (before, during and after processing), Scanner, My files (recent results), Tool chains, Settings.
7. **Every state is designed:** empty, loading, progress with cancel, success, error with a clear solution, offline, file too large.

### Layout must adapt to width, height and orientation

The layout responds to the space available, not to the device name. Use container queries and fluid sizes, so a tablet, a resized desktop window and Android split screen all work.

| Available width | Navigation | Layout |
|---|---|---|
| Under 600px (phone) | Bottom bar: Home, Scan, My files, Settings | One column. Main button fixed within thumb reach |
| 600 to 1023px (tablet, small window) | Side rail with icons | Two panes when the width allows: file preview and options |
| 1024px and wider (desktop) | Side panel with categories, can be collapsed | Preview in the center, options beside it, several files in a list |

- **Height matters too:** in landscape or windows under 500px tall, shrink the bars and move the main button beside the content. It must never be hidden.
- Rotating the device or resizing the window must not lose files, options or progress.
- Respect notches, the Android gesture bar and the on-screen keyboard.
- Touch targets are at least 48px on touch screens. Desktop can be denser.
- Works at 200% text size, with visible keyboard focus, and meets WCAG 2.2 AA contrast.

### Steps

1. Fable presents **two clearly different directions** for Home, one tool page and the Scanner, in Arabic, at phone, tablet and desktop sizes. Send me screenshots. I choose.
2. Write the chosen direction in `DESIGN.md`: colors, type, spacing, components, motion, and do and don't rules.
3. Apply it to the shared components, then to all screens and all 114 tools.
4. Fable reviews the final screenshots against the brief, lists the weak points, and fixes them.

**Done when:** automated screenshots at 360x800, 800x360, 768x1024, 1024x768, 1280x800, 1366x768, 1920x1080 and 2560x1440, in Arabic and English, light and dark, show no horizontal scrolling, no cut text and no hidden buttons. The accessibility tests pass.

---

## Stage 2: Scanner (scan to PDF)

A complete scanner, as good as the well-known scanning apps, fully offline.

1. **Capture:** live camera view with page edges highlighted, automatic capture when the page is steady, manual button, flash, and multi-page mode with a page counter. Import from the gallery too.
2. **Correct:** automatic edge detection, perspective fix, four draggable corners with a magnifier, rotate, straighten.
3. **Enhance:** Original, Auto color, Grayscale, Clean black and white, and Remove shadows. Apply to one page or all pages.
4. **Special modes:** ID card (front and back on one A4 page), book (split two facing pages), receipt (long page), whiteboard.
5. **Pages:** reorder by dragging, delete, retake, add more pages later.
6. **OCR:** Arabic and English, producing a searchable PDF. Reuse the existing OCR code. Copy the text from the screen.
7. **Export:** PDF (A4, Letter or fit to page; small, medium or high quality with the estimated size), JPG or PNG. Optional password. Automatic file name with the date, editable.
8. **Continue:** from the result, go directly to sign, stamp, compress, merge with another PDF, share or print.
9. **Desktop:** use the webcam, and images from the phone. Also support physical scanners where practical (WIA on Windows, SANE on Linux). Show me the effort first, and treat it as a separate step.
10. **Crash safety:** an unfinished scan is kept on the device and can be resumed or deleted.

**Done when:** the automatic tests pass on sample photos (tilted page, shadow, low light, dark table, white page on a white table, Arabic text), edge detection results are reported honestly with numbers, a 30-page scan finishes on a mid-range phone without crashing, and I tested it on my own phone using your checklist.

---

## Stage 3: Desktop apps (Windows and Linux)

1. **Real desktop behavior:** native open and save dialogs, drag and drop of files and folders, remember the last folder, several windows, keyboard shortcuts, printing, remembered window size, and progress on the taskbar.
2. **System integration:** "Open with Office Lab" for supported types. Right-click actions on Windows: merge, compress, convert to PDF. All optional in the installer or settings.
3. **The 22 server tools must run locally.** Reuse the command logic in `server/app/tools/`:
   - HTML and URL to PDF or image: use Electron's own Chromium.
   - Office files to PDF: use LibreOffice if installed; otherwise offer an optional engine download.
   - The rest (FFmpeg, Ghostscript, qpdf, pandoc, Calibre, OCRmyPDF): optional engine packs downloaded from inside the app, with the size shown, SHA-256 check and a delete button.
   - Show me the sizes, the licenses and the source of every pack before building this. If a tool cannot work locally, hide it in the app and tell me why.
4. **Batch:** process a whole folder, with a queue, cancel, and a clear report of failed files. Never overwrite an original file without asking.
5. **Security:** context isolation on, sandbox on, no Node access from the page, a minimal validated bridge, a strict content security policy, and external links open in the browser. Engines get arguments as a list, never through a shell string.
6. **Packages:** Windows installer plus portable version. Linux AppImage and `.deb`.
7. **Updates:** through GitHub Releases. Ask before installing, and allow turning the check off.
8. **Signing:** unsigned Windows apps show a SmartScreen warning. Research free signing for open-source projects (for example SignPath Foundation), tell me if we qualify, and write the steps. Until then, explain the warning on the download page and publish SHA-256 checksums.

**Done when:** install, use offline, update and uninstall all work on clean Windows 10, Windows 11 and Ubuntu LTS, and the tool table from Stage 0 is updated with real results.

---

## Stage 4: Android app (phone and tablet)

1. Use the adaptive layouts from Stage 1 on phones, tablets, foldables and split screen.
2. **Integration:** receive files from the Share menu and "Open with", save through the system file picker, share results, print, back button and gesture, and home-screen shortcuts for Scan, Merge PDF and Compress.
3. **Permissions:** camera only, requested when Scan is first opened. No broad storage permission.
4. **Long jobs** keep running with a progress notification and a cancel button. Process large files in pieces, and show a clear message before running out of memory.
5. Tools that cannot run offline on Android do not appear as broken buttons. Hide them, or put them in one section named "Available in the desktop app".
6. Build a signed APK for GitHub Releases and an AAB for Google Play. Follow the current target API and 16 KB page size requirements.
7. Prepare the store listing in Arabic and English, screenshots for phone and tablet, the privacy policy and the data safety answers.
8. Explain to me, step by step, the Google Play testing requirements and Android developer verification for APKs outside Play. I do the account steps myself.

**Done when:** it works in airplane mode on a phone and a tablet, rotation never loses work, and the APK installs from a GitHub release.

---

## Stage 5: Release

1. GitHub Actions builds all packages from a version tag, runs the tests and creates a **draft** release with checksums. I publish it myself.
2. Add a download page to the website in Arabic and English. It suggests the right version for the visitor's device and shows size, requirements and install steps with pictures.
3. Update `README.md`, the privacy page, `CLAUDE.md` and `docs/PROGRESS.md`.
4. Add a "Report a problem" button that opens a GitHub issue with the app version and system only, never file names or contents.
5. Give me a one-page Arabic guide: how to release a new version, and where the signing keys must be backed up. Losing the Android key can prevent future updates.

---

## Progress

- [x] Stage 0: Audit and proof of concept
- [x] Stage 1: New design with Fable
- [x] Stage 2: Scanner
- [x] Stage 3: Windows and Linux apps
- [x] Stage 4: Android app
- [x] Stage 5: Release (1.0.0 published 2026-12-23)

**Start now with Stage 0 only. When it is done, stop and report to me in simple Arabic.**
