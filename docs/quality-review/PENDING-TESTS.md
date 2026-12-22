# Tests put off until the PC is quiet (owner's decision, 2026-12-22)

The processor was at 100% from other sessions, so timings and app starts were not reliable. Run these before part 3, with nothing else running, and compare with the baseline in `docs/QUALITY-REVIEW.md`.

- [ ] The whole in-app suite: `npx playwright test -c playwright.apps.config.ts --workers=3` (baseline: 139 passed, 1 flaky, 16 skipped in 11.3 min).
- [ ] Unit tests: `npx vitest run` (baseline 204 of 205).
- [ ] `tests/e2e/pdf.spec.ts` "merging a 200-page PDF keeps the page responsive": timed out once under load after step 2.
- [ ] `tests/apps/desk.spec.ts` "a file opened with the app…" and "a whole folder…": stopped at the app's start (over 30 s) after step 3; not yet seen passing with the step 3 changes.
- [ ] `tests/apps/shell.spec.ts` "a saved HTML page becomes a PDF…": passed alone but took 1.2 min instead of 12 s.
- [ ] App start, tool opening and the 30-page scan timings (`node review/start.mjs`, `review/last.mjs`, the scan test).
- [ ] Linux and Android: the CI run of the branch (`apps.yml`).
- [ ] Android share sheet (`@capacitor/share`): written without a device; the CI emulator only proves the app builds and starts. The owner's phone is the real test.
