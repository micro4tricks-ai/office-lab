import { mkdtempSync, copyFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { launch, fx, timed } from './app.mjs';
const say = (...x) => console.log(...x);
const P = 'C:/Users/Admin/office-lab-packs';
const run = async (name, env, work) => { const a = await launch({ width: 1366, height: 768, env: { OFFICE_LAB_ONLY_PACKS: '1', OFFICE_LAB_PACK_FILES: P, ...env } }); const p = a.page;
  const text = async (sel = '.page') => (await p.locator(sel).first().innerText().catch(() => '(none)')).replace(/\n+/g, ' | ').slice(0, 900);
  const step = async (n) => { await p.waitForTimeout(900); await a.shot(n); say(`\n[${n}]`, await text()); };
  try { await work(a, p, step, text); } finally { say('LOG', a.log.slice(0, 5)); await a.close(); } };
// first time: no engine yet
await run('first', { OFFICE_LAB_ENGINES: mkdtempSync(join(tmpdir(), 'rozma-noeng-')) }, async (a, p, step) => {
  await step('j4-0-home-no-engines');
  await a.go('ar/word-to-pdf/'); await step('j4-1-word-first-time');
  await p.getByTestId('file-input').setInputFiles(fx('doc/report.docx')).catch((e) => say('no input', String(e).slice(0, 90))); await step('j4-2-word-file-no-engine');
});
// with the engines unpacked
const out = 'E:/Projects/office-lab/web/review/out';
await run('ready', { OFFICE_LAB_ENGINES: P + '/engines' }, async (a, p, step) => {
  await a.go('ar/word-to-pdf/'); await p.getByTestId('file-input').setInputFiles(fx('doc/report.docx')); await step('j4-3-word-ready');
  const [ms] = await timed(async () => { await p.getByTestId('run').click(); await p.locator('.done, .problem').first().waitFor({ timeout: 150000 }); });
  say('word→pdf ms', ms); await step('j4-4-word-done');
  await p.locator('.done .btn >> text=حفظ').first().click().catch(() => {}); await p.waitForTimeout(2500); say('saved', await a.savedFiles());
  await a.go('ar/pdf-to-word/'); await p.getByTestId('file-input').setInputFiles(fx('ocr/scan.pdf')); await step('j4-5-p2w-ready');
  const [ms2] = await timed(async () => { await p.getByTestId('run').click(); await p.locator('.done, .problem').first().waitFor({ timeout: 150000 }); });
  say('pdf→word ms', ms2); await step('j4-6-p2w-done');
  await p.locator('.done .btn >> text=حفظ').first().click().catch(() => {}); await p.waitForTimeout(2500); say('saved', await a.savedFiles());
});
