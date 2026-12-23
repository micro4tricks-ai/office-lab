import { copyFileSync, mkdirSync } from 'node:fs'; import { basename, join } from 'node:path';
import { launch, fx, timed, web } from './app.mjs';
const P = 'C:/Users/Admin/office-lab-packs'; const out = join(web, 'review/out'); mkdirSync(out, { recursive: true });
const a = await launch({ width: 1366, height: 768, env: { OFFICE_LAB_ONLY_PACKS: '1', OFFICE_LAB_PACK_FILES: P, OFFICE_LAB_ENGINES: P + '/engines' } }); const p = a.page;
async function tool(id, files, pre) {
  await a.go(`ar/${id}/`); await p.getByTestId('file-input').setInputFiles(files); await p.waitForTimeout(500); if (pre) await pre();
  const [ms] = await timed(async () => { await p.getByTestId('run').click(); await p.locator('.done, .problem').first().waitFor({ timeout: 150000 }); });
  const bad = await p.locator('.problem').count(); const before = (await a.savedFiles()).length;
  if (!bad) { await p.getByRole('button', { name: /^حفظ/ }).first().click(); await p.waitForFunction(() => true); for (let i = 0; i < 40 && (await a.savedFiles()).length === before; i++) await p.waitForTimeout(150); }
  const f = (await a.savedFiles()).slice(before); for (const x of f) copyFileSync(x, join(out, `${id}__${basename(x).replace(/^\d+-/, '')}`));
  console.log(id, ms + ' ms', bad ? 'PROBLEM: ' + (await p.locator('.problem').innerText()).replace(/\n+/g, ' | ') : f.map((x) => basename(x)).join(','));
}
await tool('word-to-pdf', fx('doc/report.docx'));
await tool('word-to-pdf', fx('doc/report.docx'));
await tool('pdf-to-word', fx('pdf/text3.pdf'));
await tool('excel-to-pdf', fx('data/sales.xlsx'));
await tool('pdf-to-excel', fx('pdf/form.pdf'));
await tool('ocr-pdf', fx('ocr/scan.pdf'));
await tool('excel-to-csv', fx('data/sales.xlsx'));
await tool('image-to-pdf', [fx('ocr/photo-letter.jpg'), fx('ocr/arabic.png')]);
console.log(a.log.slice(0, 5)); await a.close();
