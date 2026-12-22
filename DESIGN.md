# Rozma «روزمة» design system (direction C2, "colour tiles")

The owner chose this design on 2026-12-20. It is the interface of the apps; the code is in `web/src`.

| File | What it is |
|---|---|
| `web/src/lib/styles/tokens.css` | All design tokens, light and dark, plus the ten tool colour families |
| `web/src/lib/styles/components.css` | Every component and the responsive rules. Logical properties only, so one sheet serves RTL and LTR |
| `web/src/lib/components/` | `Shell` (rail and bottom bar), `Tile`, `ToolCell`, `ToolRunner` (a file tool from start to end), `DonePanel`, `OptionsForm`, `FilePreview`, `Ui` (interface icons) |
| `web/src/lib/tools-ui.json` | The 16 Home groups with their tool ids, short Arabic and English labels, and hue |
| `web/static/tool-icons/<tool-id>.svg` | The 114 tool icons |
| `design/` | The scripts that drew the icons (kept as the source; their paths are from the prototype) |

Interface icons: use a Phosphor name in `<Ui name="…">`, then run `node scripts/ui-icons.mjs` in `web/`.
The Scanner (`web/src/lib/scan/`) uses the scanner classes in `components.css`.

## 1. The idea

Rozma is a drawer of small, friendly apps. Every tool is a coloured app tile; you find the tile, it opens, you finish, you leave.

- **The tile is the identity.** Tools are recognised by tile colour and drawing first, name second. Colour means file family (red = PDF pages, blue-ink = edit and sign, teal = images, green = tables, orange = OCR, amber = office helpers, rose = media, slate = files and data, brown = e-books).
- **White cards on a light grey page.** Cards group, they do not decorate. One soft shadow, large radii, plenty of air inside.
- **The tool's colour leads its page.** Put `.hue-<name>` on the tool page: the preview well, the selected option, the progress bar and the main button all take the tool's family colour. Shared screens (Home, My files, Chains, Settings, Scanner) use the brand teal.
- **One main button per screen**, a full pill, always visible. Everything else is quieter.
- **Friendly, not an ERP.** No tables, no dense toolbars, no hairline grids. Files are drawn pages, choices are cards with a sentence, results are pictures (before/after bars).
- **Arabic first.** Layout, drawn pages and arrows are designed in RTL; LTR is the mirror through logical properties.

## 2. Colour tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#eceff3` | `#0b1115` | Page behind the cards |
| `--card` | `#ffffff` | `#151e25` | Cards, rail, bars, fields |
| `--sunk` | `#f3f5f8` | `#0f171c` | Wells inside a card, segmented control track |
| `--line` | `#dfe4ea` | `#27343e` | Hairlines, quiet borders |
| `--line-strong` | `#8a97a3` | `#6f7f8c` | Borders that must be seen alone (inputs, radio) |
| `--ink` | `#15222c` | `#e7edf2` | Titles, main text |
| `--ink2` | `#33424e` | `#c9d3db` | Labels, secondary text |
| `--muted` | `#53616d` | `#a3b0bb` | Helper text, placeholders |
| `--brand` / `--on-brand` | `#0c5f5b` / `#fff` | `#62cdc1` / `#05211e` | Brand buttons, selected state |
| `--brand-tint` / `--brand-wash` / `--brand-line` | `#dcedeb` / `#f0f7f6` / `#8dbdb8` | `#173b39` / `#12211f` / `#2f6b66` | Selected nav pill and hover / soft fills / dashed borders |
| `--ok`, `--warn`, `--err`, `--info` (+ `-tint`) | `#17794a`, `#8a4b00`, `#b3261e`, `#0055a6` | `#7dd3a0`, `#f0b56a`, `#ffb4ab`, `#8cc2ff` | Status icon/text on its tint |
| `--cam`, `--cam-ink`, `--cam-accent` | `#10161b`, `#f2f6f9`, `#5fe0d1` | same | Scanner chrome, dark in both themes |

Tool colour families (`.hue-red`, `amber`, `green`, `teal`, `blue`, `orange`, `rose`, `slate`, `ink`, `brown`) each give:
`--h1`/`--h2` (tile gradient), `--h-deep` + `--h-on` (main button and selected marks; white text passes 4.5:1, inverted in dark), `--h-tint` (page wash), `--h-soft` (filled shapes, soft button), `--h-line` (dashed and bar tracks), `--h-ink` (coloured text). Values are generated in OKLCH from one hue angle and one chroma factor per family (`build/hues.json`), so a new family is one line.

Measured: lowest text contrast over all 83 screens is 5.52:1 in light and 7.28:1 in dark (text on flat backgrounds; the check skips text over gradients and drawings).

## 3. Type

One family, **Readex Pro** (Arabic + Latin, weights 400/500/600/700, bundled locally). Sizes are in `rem` so the whole interface follows the system text size.

| Token | Size at 100% | Use |
|---|---|---|
| `--fs-xs` | 11.5px | Navigation labels, tiny meta |
| `--fs-sm` | 12.8px | Tool labels, helper text, section titles |
| `--fs-md` | 14px | Body, buttons |
| `--fs-lg` | 16px | Card titles, inputs, big buttons |
| `--fs-xl` | 19px | Page titles |
| `--fs-2xl` | 24px | Result and problem headlines |
| `--fs-3xl` | 32px | Big numbers (percent, total) |

Weights: 400 body, 500 labels on controls, 600 titles and buttons, 700 page titles and numbers. Line height 1.5 (1.3 for titles). Sentence case, no all-caps. Numbers are Latin digits wrapped in `.num` (LTR, tabular). File names use `.fname` (`unicode-bidi: plaintext`) so an Arabic name reads right-to-left with its extension at the end.

## 4. Space, radii, shadows, motion

- **Space:** 4px steps: `--s1` 4, `--s2` 8, `--s3` 12, `--s4` 16, `--s5` 20, `--s6` 24, `--s7` 32, `--s8` 40. Card padding 20 (16 on phone), gap between cards 12 to 14, page padding 28 desktop / 16 tablet / 12 phone.
- **Radii:** `--r-sm` 10 (thumbnails), `--r-md` 14 (inputs, option cards, notes), `--r-lg` 20 (cards), `--r-xl` 26 (dialogs and sheets), `--r-pill` (buttons, search, tabs, chips), `--r-tile` 27% (icon tiles).
- **Shadows:** `--sh-card` (resting card, barely there), `--sh-raise` (hover, floating round buttons), `--sh-float` (dialogs, toast, dragged card, document previews), `--sh-tile` (icon tiles, plus a coloured drop shadow from the tile's own hue).
- **Motion:** `--t-fast` 120ms for hover and press, `--t` 200ms for switches and toasts, `--t-slow` 320ms for sheets and progress, ease `cubic-bezier(.2,.7,.2,1)`. Motion only answers an action (press, open, progress). All of it is inside `prefers-reduced-motion: no-preference`.
- **Sizes:** `--touch` 48px, `--ctl` 46px desktop / 48px touch, `--rail` 84 / 76 / 68px, `--icon` 58 / 54 / 56 / 44px (desktop / tablet / phone / short window), `--pitch` = width of one Home cell.

## 5. Components and their states

| Component | Class | States and notes |
|---|---|---|
| App shell | `.app`, `.rail`, `.bottom`, `.main`, `.page` | Rail on ≥600px, bottom bar under 600px. `.app.focus` hides the bottom bar on task screens |
| Navigation item | `.navi` | default, hover, `.on` (filled icon in a tinted pill, `aria-current`) |
| Button | `.btn` | brand (default), `.act` (tool colour), `.soft`, `.act-soft`, `.line`, `.ghost`, `.danger`, `[disabled]`; sizes default / `.big` / `.wide` |
| Icon button | `.iconbtn` | 48px round; `.sm` 40px on desktop only; `.on-card` on the page background |
| Search | `.search` | empty with hint and `Ctrl K`, focused (brand ring), filled with clear button |
| Category tabs | `.tabs`, `.tab`, `.tabsmore` | `.on`; when they overflow a fade and an arrow appear at the far end |
| Tool cell | `.tool`, `.tile`, `.tname` | default, hover, `.big` (most used), `.pc` + `.pcmark` (not available on this device) |
| Card and section title | `.card`, `.sh` | |
| Tool header | `.thead`, `.local` | back, tile, name, one line of help, "on your device" chip |
| File bar | `.filebar`, `.ftype`, `.fname` | name, pages and size, change file |
| Pick target | `.pick` | empty state of a file tool; dashed, tool tint, big tile, button |
| Recent files | `.rfile` | quick re-open in the empty state |
| Choice cards | `.choices`, `.choice` | default, `.on`, disabled while working; shows the expected size |
| Segmented control | `.seg` | 2 to 4 short choices; `.q3` variant with a second line |
| Switch | `.sw`, `.track` | off, `.on` |
| Chips | `.chip` | default, `.on` |
| Input | `.field`, `.label`, `.input`, `.help`, `.errtx` | default, focus, `.bad` with message, `.xl` for the main number, unit suffix |
| Progress | `.prog`, `.bar` | percent, what is happening, time left; cancel is the main button |
| Result | `.done`, `.okhead`, `.bars`, `.acts`, `.nexttools`, `.preview` | before/after bars, save / share / print, continue with another tool |
| Problem | `.problem`, `.badge`, `.ways`, `.way` | error (red) and warning (amber); always one sentence on what happened plus the ways out |
| Note and banner | `.note` (`.ok`, `.warn`, `.err`), `.banner` | inline message; banner is the offline strip |
| Files in order | `.flist`, `.fcard` | default, `.drag` (lifted and tilted), `.add`; order badge, up/down, remove. Cards on wide screens, rows on phone |
| Page editor | `.edbar`, `.tb`, `.edstage`, `.edpage`, `.placed`, `.hd`, `.minibar`, `.pager`, `.sigs`, `.thumbs` | tool on/off, placed object with four handles and a small dark toolbar |
| Calculator | `.calc`, `.result`, `.rline`, `.rtotal`, `.words` | no main "run" button; result updates live, main button copies |
| Dialog / sheet | `.scrim`, `.dialog`, `.grab`, `.dacts` | centred dialog on ≥600px, bottom sheet on phone (same markup) |
| Toast | `.toast` | message plus one action |
| Scanner | `.scan`, `.cam`, `.view`, `.camtop`, `.modes`, `.cambot`, `.shutter`, `.pcount`, `.camhint`, `.cpill`, `.cbtn`, `.filters`, `.flt`, `.pgrid`, `.pg` | live with detected edges, correction with four corners and loupe, filter strip, page review with selected page actions |
| Lists | `.frows`, `.frow`, `.fthumb`, `.day`, `.resume`, `.empty` | My files rows, unfinished scan card, empty state |
| Chains | `.chain`, `.steps`, `.step`, `.arw`, `.builder`, `.bstep`, `.io` | saved chain = tiles joined by arrows; builder adds steps and shows what goes in and out |
| Settings | `.setcard`, `.srow`, `.themes`, `.theme`, `.meter`, `.about` | |
| Drawn page | `.paper` | SVG stand-in for a document preview; in the app this is the real first-page render |

## 6. Layout rules

Width (viewport of the app window, so split screen and resized windows follow the same rules):

| Width | Navigation | Home | Task screens |
|---|---|---|---|
| under 600px | Bottom bar, 5 items. Hidden inside a task | Starts from the job: two doors (scanner, open a file), eight job cards in two columns, the recent strip, "all tools". The shelves and the type tabs open from a card or from "all tools"; the back button returns | One column. Main button pinned to the bottom edge with the safe area |
| 600 to 1023px | Rail 76px, icons with labels | 8 columns (82px cells), the scanner door alone (no drop target), the recent line | Two panes: stage and a 264 to 300px options pane. Toolbar labels collapse to icons |
| 1024px and wider | Rail 84px | 12 columns at 1280, 18 at 1920; two doors side by side (drop target, scanner), then the recent line | Stage in the centre, options pane 300 to 360px, main button at the bottom of the pane |

Height:

- On ≥600px a task page fills the window exactly; the stage and the options scroll inside and the main button never leaves the screen.
- Under 500px tall (landscape phone, split screen): rail shrinks to 68px without the brand name, Home puts search, open and tabs on one row and uses 44px icons (the doors give their height to tools), tool pages drop the help line and hint, option cards lose their second line, and the scanner moves the shutter into a column beside the picture with the top bar floating over it.
- Home shelves are packed by script (`packShelves`): groups keep their order, two small ones (`pdf-safe`, `ocr`) may fill a row, every row ends flush.
- Home's groups follow how common the job is on the computer (to PDF, from PDF, pages, edit, protect, text, pictures, tables, documents, office, files, media, books); data formats are last and never fill a gap higher up. A phone does not copy this order: it starts from the jobs.
- The recent line holds the person's own last tools, then the common ones, eight at most, none twice, only what this device can run. It is a row of small shortcuts with the same short names as the tiles; the large tiles themselves are never doubled.
- With a keyboard and mouse, Home opens with the focus in search.
- Touch targets are at least 48x48 under 1024px. Desktop may use 40px icon buttons.
- 200% text: sizes are `rem`; Home falls to 2 columns, bars and buttons grow, nothing is clipped. Navigation labels stop growing at 14px.

## 7. Icons

Construction (all in `build/gen-icons.cjs`):

- 48x48 canvas, drawing scaled to 80% and centred on the tile. Tile: 12.5 radius, vertical gradient `--h1` to `--h2`.
- Shapes: white sheets with a folded corner (stroke 1.5 in the tile colour so stacked sheets separate), semi-transparent white for the sheet behind, text lines in the family's light tone, marks in the family's deep tone, arrows and outlines in white, round line caps, stroke 1.75 (2.1 and 2.5 for emphasis).
- Conversions always read the Arabic way: source sheet behind on the right, result sheet in front on the left, a small hooked arrow between them, each sheet carrying its format mark in its own family colour.
- Format badges (JSON, WEBP, ZIP…) are a dark pill at the bottom-left, 15 units tall with bold 8.4 to 10.4 unit letters, so they stay readable at 44px. Never more than five characters.
- Small glyphs inside drawings come from Phosphor (fill or bold weight).
- Files are standalone: no `<style>`, no classes, every colour an attribute, gradient id `ol-<tool-id>`. Safe to inline many on one page or to use as `<img>`.

To add a tool icon:

1. In `gen-icons.cjs` add one `def('<tool-id>', '<hue>', …)` line using the helpers (`sheet`, `lines`, `conv`, `badge`, `pic`, `vid`, `table`, `ph`, `T`). Reuse a motif from the same group first.
2. Add the tool to its group in `build/data.cjs` with a short Arabic and English label (two words if possible, never more than two lines at 82px).
3. Run `node build/gen-icons.cjs`, then from `web/`: `node ../apps/out/design/d/build/flatten-icons.cjs`, then `node ../apps/out/design/d/build/data.cjs`.
4. Look at it at 44px beside its neighbours: it must be recognisable without the label and different from the tools next to it.

## 8. Groups and labels

`tools-ui.json` is the source: 10 category tabs, 12 most-used tools, and the 16 Home groups (`pdf-pages`, `pdf-edit`, `pdf-to`, `pdf-from`, `pdf-safe`, `img-conv`, `img-edit`, `ocr`, `xl-conv`, `xl-tidy`, `data-fmt`, `docs`, `office`, `files`, `media`, `ebook`) with every tool id, its short Arabic and English label and its hue. 21 tools are marked `desktopOnly` (they run on the server today and need the desktop engines).

## 9. Do and don't

Do

- Lead every tool page with the tool's own tile and colour family.
- Keep one main button, a full pill, in the same place: bottom of the options pane, or pinned to the bottom edge on phone.
- Say what happened and offer the way out in the same place (wrong password: the field is right there; file too large: split it, or use the desktop app).
- Show sizes, counts and time as plain numbers with units; show a saving as a picture.
- Use a drawn or real page preview instead of a file name alone.
- Write simple Modern Standard Arabic with the terms common online. Name a button by what it does: «ضغط الملف», «حفظ». Scanning is «المسح الضوئي» and the scanner «الماسح الضوئي»; never «امسح» or «المسح» alone, which read as deleting. Units are «ميجابايت» and «جيجابايت». No "browser" and no program names in what the apps show.
- In the scanner's review the pages come first, with no instruction card above them. A page's name and its three-dots button sit under the page, never on the document. The look of all pages is chosen from small pictures of the real page, made in the background and never in the way of the person's own work. On a phone one page is shown large with the others in a strip under it: the first touch shows a page, the second edits it.
- The scanner is one tap from Home on every size (a door on Home, plus its place in the navigation). No button on Home may look like the scanner and do something else.
- In the apps, look-alike tools are one tool with a choice (Compress PDF: light to smallest, or a target size). Offer a choice only where the device can do it, and name it by what it does, not by a promise ("strongest", not "smallest possible").
- Offer saving a thing (a signature, a stamp) after it exists, not before.
- Keep tools a device cannot run visible in their own "available in the desktop app" group, greyed with a monitor mark, and explain in one sheet.

Don't

- No tables, data grids or dense toolbars. A list of files is cards or roomy rows.
- No second accent colour on a tool page, no gradients outside the tiles, no glass, no emoji.
- No text on a tile gradient, and no white text on `--h2`; use `--h-deep`.
- No fixed heights on anything that holds text.
- No physical `left`/`right` in CSS. Do not put `direction` on an absolutely positioned element (logical insets follow the element's own direction).
- No hover-only actions. Drag always has a button alternative (the up and down arrows).
- Do not shrink a touch target under 48px on tablet or phone to make things fit; collapse labels to icons or wrap instead.

## 10. Licences

- Readex Pro: SIL Open Font License 1.1 (`fonts/OFL-Readex-Pro.txt`).
- Phosphor Icons: MIT (`icons/LICENSE-Phosphor-MIT.txt`). Used for UI icons and small glyphs inside tool icons.
- opentype.js (MIT) is used only at build time to turn letters into outlines.
- All drawings (tool icons, pages, scanner scene) are original work for this project.

## Owner's rules

- **VAT calculator:** the visitor types the rate. No preset or suggested rates, no country names, and the field starts empty (12.5 in the mock-up is only an example).
- No text-only lists as the main way to find tools, and no long category list at the side: both were rejected.
