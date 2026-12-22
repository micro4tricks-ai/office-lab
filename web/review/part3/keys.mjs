// Keyboard only: reach search, open a tool, run it and save. Where the focus is at each stop and whether it can be seen.
import { launch, fx, say } from './lib.mjs';
const a = await launch({ width: 1366, height: 768 });
const p = a.page;
const where = () => p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return 'BODY (focus lost)'; const s = getComputedStyle(e); const r = e.getBoundingClientRect(); const ring = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'; const on = r.width > 0 && r.bottom > 0 && r.top < innerHeight; return `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${String(e.className).split(' ').slice(0, 2).join('.')} "${(e.getAttribute('aria-label') || e.textContent.trim() || e.getAttribute('placeholder') || '').replace(/\s+/g, ' ').slice(0, 26)}"${ring ? '' : ' NO-RING'}${on ? '' : ' OFF-SCREEN'}${e.matches('.visually-hidden, [aria-hidden=true]') ? ' HIDDEN-ELEMENT' : ''}`; });
const press = async (k, n = 1) => { const seen = []; for (let i = 0; i < n; i++) { await p.keyboard.press(k); await p.waitForTimeout(80); seen.push(await where()); } return seen; };
say('at start:', await where());
// Tab order from the start
await p.keyboard.press('Escape');
say('first 10 tabs on Home:'); for (const s of await press('Tab', 10)) say('   ', s);
await a.go('ar/'); await p.waitForTimeout(800);
say('focus after coming back to Home:', await where());
await p.keyboard.type('دمج'); await p.waitForTimeout(400);
say('typed دمج; hits:', await p.locator('.hits .hit strong').allInnerTexts());
say('ArrowDown from the box:', await press('ArrowDown', 1));
await a.go('ar/'); await p.waitForTimeout(600); await p.keyboard.type('دمج'); await p.waitForTimeout(300);
say('Enter in the box:'); await p.keyboard.press('Enter'); await p.waitForTimeout(700); say('   url', p.url().replace('app://office-lab', ''), 'focus', await where());
if (!/merge-pdf/.test(p.url())) { say('   ENTER IN THE SEARCH BOX DOES NOT OPEN THE FIRST RESULT'); let n = 0; for (; n < 30; n++) { await p.keyboard.press('Tab'); await p.waitForTimeout(50); if (await p.evaluate(() => document.activeElement?.matches('a.hit'))) break; } say('   Tab presses from the search box to the first result:', n + 1, '→', await where()); await p.keyboard.press('Enter'); await p.locator('.thead').waitFor({ timeout: 10000 }).catch(() => {}); await p.waitForTimeout(500); say('   url', p.url().replace('app://office-lab', '')); }
await a.shot('keys-1-tool'); say('focus on the tool page at arrival:', await where());
say('tabs on the empty tool page:'); const stops = await press('Tab', 8); for (const s of stops) say('   ', s);
// Shift+Tab back to the choose button, try Enter with a file chooser
let chooser = false;
for (let i = 0; i < 14; i++) { const w = await where(); if (/اختر ملف/.test(w)) break; await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(60); }
say('on the choose button:', await where());
const fc = p.waitForEvent('filechooser', { timeout: 4000 }).then(async (c) => { chooser = true; await c.setFiles([fx('pdf/text3.pdf'), fx('pdf/photo.pdf')]); }).catch(() => {});
await p.keyboard.press('Enter'); await fc;
if (!chooser) { say('(the file window could not be driven by the script; files given directly — the Enter key itself did open something:', await a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 'windows)'); await p.keyboard.press('Escape'); await p.getByTestId('file-input').setInputFiles([fx('pdf/text3.pdf'), fx('pdf/photo.pdf')]); }
await p.waitForTimeout(1200);
say('focus after the files came in:', await where());
say('tabs with two files in the list:'); let onRun = false; const seq = [];
for (let i = 0; i < 30; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(60); const w = await where(); seq.push(w); if (await p.evaluate(() => document.activeElement?.dataset?.testid === 'run')) { onRun = true; break; } }
for (const s of seq) say('   ', s);
say('reached the run button by Tab:', onRun, 'after', seq.length, 'tabs');
await a.shot('keys-2-run-focused');
await p.keyboard.press('Enter'); await p.locator('.done').waitFor({ timeout: 60000 }).catch(() => say('RUN DID NOT START WITH ENTER')); await p.waitForTimeout(600);
say('focus when the result appears:', await where());
await a.shot('keys-3-done');
const seq2 = []; let onSave = false;
for (let i = 0; i < 25; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(60); const w = await where(); seq2.push(w); if (/"حفظ/.test(w)) { onSave = true; break; } }
for (const s of seq2) say('   ', s);
say('reached Save by Tab:', onSave, 'after', seq2.length, 'tabs');
await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
say('saved by keyboard:', await a.savedFiles(), '| focus after saving:', await where(), '| went-to line:', await a.text('[data-testid=saved-where]'));
// arrows on the reorder list, Escape, "/" and Ctrl+K
await a.go('ar/'); await p.waitForTimeout(600); await p.locator('.rail a, nav a').first().focus().catch(() => {}); await p.keyboard.press('Control+k'); await p.waitForTimeout(150); say('Ctrl+K →', await where());
await p.locator('.tab').first().focus(); await p.keyboard.press('/'); await p.waitForTimeout(150); say('"/" →', await where());
// the scanner review by keyboard: reach a page's dots and move it
await a.go('ar/scan/'); await p.getByTestId('scan-input').waitFor({ state: 'attached' }); await p.getByTestId('scan-input').setInputFiles(['tilted-1', 'shadow-1', 'white-1'].map((n) => fx(`scan/${n}.jpg`)));
await p.waitForFunction(() => document.querySelectorAll('[data-testid=scan-page]').length >= 3 && !document.querySelector('.pg .wait'), null, { timeout: 120000 }); await p.waitForTimeout(1500);
say('scanner review, focus at arrival:', await where()); say('tabs:'); for (const s of await press('Tab', 14)) say('   ', s);
// dialogs: focus trapped? open delete dialog by keyboard
await p.locator('.pg .dots').first().focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(200); const t3 = await press('Tab', 4); say('after dots+Enter, 4 tabs:', t3);
await p.keyboard.press('Enter'); await p.waitForTimeout(400); say('delete dialog open:', await p.locator('.dialog').count(), 'focus:', await where());
const inDialog = []; for (let i = 0; i < 6; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(60); inDialog.push(await p.evaluate(() => (document.activeElement?.closest('.dialog') ? 'in' : 'OUT:' + (document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent.trim().slice(0, 15))))); }
say('tabbing in the dialog (trap?):', inDialog);
await p.keyboard.press('Escape'); await p.waitForTimeout(300); say('Escape closes it:', !(await p.locator('.dialog').count()), 'focus returns to:', await where());
// a Markdown file that carries a script: does anything run?
await a.go('ar/markdown-to-pdf/'); await p.getByTestId('md-source').waitFor({ timeout: 20000 }).catch(() => {});
if (await p.getByTestId('md-source').count()) { await p.getByTestId('md-source').fill('# عنوان\n\n<img src=x onerror="top.document.title=\'PWNED\'">\n\n<script>top.document.title=\'PWNED\'</script>\n\n[رابط](javascript:top.document.title=\'PWNED\')\n'); await p.waitForTimeout(2500); say('markdown with a script: window title now:', await p.title(), '| preview has img/script elements:', await p.frameLocator('[data-testid=md-preview]').locator('img[onerror], script:not([src])').count().catch(() => 'n/a'), '| links:', await p.frameLocator('[data-testid=md-preview]').locator('a').evaluateAll((e) => e.map((x) => x.getAttribute('href'))).catch(() => 'n/a')); }
say('LOG', a.log.slice(0, 6));
await a.close();
