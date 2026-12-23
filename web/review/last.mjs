import { readFileSync } from 'node:fs';
import { launch, fx, timed } from './app.mjs';
const say = (...x) => console.log(...x);
const P = 'C:/Users/Admin/office-lab-packs';
const a = await launch({ width: 1366, height: 768, env: { OFFICE_LAB_ONLY_PACKS: '1', OFFICE_LAB_PACK_FILES: P, OFFICE_LAB_ENGINES: P + '/engines' } }); const p = a.page;
const text = async (sel = '.page') => (await p.locator(sel).first().innerText().catch(() => '(none)')).replace(/\n+/g, ' | ').slice(0, 500);
// cancel halfway (a slow engine job)
await a.go('ar/word-to-pdf/'); await p.getByTestId('file-input').setInputFiles(fx('doc/report.docx')); await p.getByTestId('run').click(); await p.waitForTimeout(1200);
await a.shot('j8-8-progress'); say('[progress]', await text());
const cancel = p.getByRole('button', { name: /إلغاء/ }).first(); say('cancel button', await cancel.count());
if (await cancel.count()) { const [ms] = await timed(async () => { await cancel.click(); await p.waitForFunction(() => !document.querySelector('.prog')); }); say('cancel took ms', ms); await p.waitForTimeout(500); say('[after cancel]', await text()); await a.shot('j8-9-cancelled'); }
// opening tools: time to usable, ten tools
const ids = ['merge-pdf', 'compress-pdf', 'sign-pdf', 'ocr-image', 'compress-image', 'pdf-to-word', 'image-to-pdf', 'organize-pdf', 'vat-calculator', 'translate-document']; const times = [];
for (const id of ids) { await a.go('ar/'); await p.locator('.shelves[style]').waitFor(); const [ms] = await timed(async () => { await p.locator(`.shelves a.tool[href*="/${id}/"]`).first().click(); await p.locator('.thead').waitFor(); await p.waitForLoadState('networkidle'); }); times.push(ms); }
say('open tool ms', times.join(' '), 'median', [...times].sort((x, y) => x - y)[5]);
// memory after the work
say('memory MB', await a.app.evaluate(({ app }) => Math.round(app.getAppMetrics().reduce((n, m) => n + m.memory.workingSetSize, 0) / 1024)));
// keyboard: tab order on Home, focus visible
await a.go('ar/'); await p.locator('.shelves[style]').waitFor(); const seen = [];
for (let i = 0; i < 8; i++) { await p.keyboard.press('Tab'); seen.push(await p.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return (e.getAttribute('aria-label') || e.textContent.trim() || e.tagName).slice(0, 18) + (s.outlineStyle !== 'none' || s.boxShadow !== 'none' ? '' : ' (NO RING)'); })); }
say('tab order:', seen.join(' → '));
// 200% text
await p.evaluate(() => (document.documentElement.style.fontSize = '200%')); await p.waitForTimeout(600); await a.shot('d-home-200');
say('200% sideways', await p.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.main,.page')].some((x) => x.scrollWidth > x.clientWidth + 1)));
say('LOG', a.log.slice(0, 4)); await a.close();
