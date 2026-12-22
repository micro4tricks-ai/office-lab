import { readFileSync, writeFileSync } from 'node:fs';
import { launch, fx, timed } from './app.mjs';
const a = await launch({ width: 1366, height: 768 }); const p = a.page; const say = (...x) => console.log(...x);
const text = async (sel = '.page') => (await p.locator(sel).first().innerText().catch(() => '(none)')).replace(/\n+/g, ' | ').slice(0, 700);
const step = async (name) => { await p.waitForTimeout(700); await a.shot(name); say(`\n[${name}]`, await text()); };
// job 5
await a.go('ar/ocr-image/');
await p.getByTestId('file-input').setInputFiles(fx('ocr/photo-letter.jpg')); await step('j5-2-ocr-file');
const [ms] = await timed(async () => { await p.getByTestId('run').click(); await p.waitForFunction(() => !document.querySelector('.prog') && document.querySelector('.done, [data-testid=result-text]'), null, { timeout: 90000 }); });
say('OCR ms', ms); await step('j5-3-ocr-done');
const got = await p.getByTestId('result-text').inputValue().catch(async () => await p.getByTestId('result-text').innerText().catch(() => ''));
writeFileSync('review/ocr-out.txt', got); say('OCR chars', got.length, '| expected', readFileSync(fx('ocr/photo-letter.txt'), 'utf8').length);
// job 8: mistakes
await a.go('ar/compress-pdf/'); await p.getByTestId('file-input').setInputFiles(fx('pdf/locked.pdf')); await step('j8-1-locked-in-compress');
if (await p.getByTestId('run').isEnabled().catch(() => false)) { await p.getByTestId('run').click(); await step('j8-2-locked-run'); }
await a.go('ar/unlock-pdf/'); await p.getByTestId('file-input').setInputFiles(fx('pdf/locked.pdf')); await step('j8-3-unlock');
const pw = p.locator('input[type=password], .work input[type=text]').first();
if (await pw.count()) { await pw.fill('wrong'); await p.getByTestId('run').click(); await step('j8-4-wrong-password'); }
await a.go('ar/merge-pdf/'); await p.getByTestId('file-input').setInputFiles([fx('wrong.pdf'), fx('pdf/text3.pdf')]); await step('j8-5-damaged-added');
if (await p.getByTestId('run').isEnabled().catch(() => false)) { await p.getByTestId('run').click(); await step('j8-6-damaged-run'); }
await a.go('ar/compress-image/'); await p.getByTestId('file-input').setInputFiles(fx('pdf/text3.pdf')).catch((e) => say('wrong type refused by input', String(e).slice(0, 80))); await step('j8-7-wrong-type');
say('\nLOG', a.log.slice(0, 8));
await a.close();
