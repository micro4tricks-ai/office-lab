import { launch, fx, timed } from './app.mjs';
import { readFileSync } from 'node:fs';
const a = await launch({ width: 1366, height: 768 });
const p = a.page; const say = (...x) => console.log(...x);
const text = async (sel) => (await p.locator(sel).first().innerText().catch(() => '(none)')).replace(/\n+/g, ' | ');
// --- job 2 goes on: compress from the result, then save
await a.go('ar/merge-pdf/');
await p.getByTestId('file-input').setInputFiles([fx('pdf/text3.pdf'), fx('pdf/photo.pdf'), fx('pdf/form.pdf')]);
await p.getByTestId('run').click(); await p.locator('.done').waitFor();
await p.locator('.nexttools >> text=ضغط').first().click();
await p.waitForTimeout(1500); say('J2 after next→compress url', p.url()); await a.shot('j2-4-compress-carried');
say('J2 compress page:', await text('.work, .page'));
if (await p.getByTestId('run').count()) { await p.getByTestId('run').click(); await p.locator('.done').waitFor({ timeout: 60000 }); say('J2 compress done:', await text('.done')); await a.shot('j2-5-compress-done');
  await p.locator('.done .btn >> text=حفظ').first().click(); await p.waitForTimeout(1500); say('saved:', await a.savedFiles()); await a.shot('j2-6-saved'); say('after save:', await text('.done')); }
// organize: does it take the file from "next"? it is not in the list → from Home
await a.go('ar/organize-pdf/'); await p.waitForTimeout(600); await a.shot('j2-7-organize-empty'); say('J2 organize empty:', await text('.page'));
// --- job 6: 20 photos
await a.go('ar/compress-image/');
await p.getByTestId('file-input').setInputFiles(Array.from({ length: 20 }, (_, i) => ({ name: `صورة ${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: readFileSync(fx('pdf/photo-src.jpg')) })));
await p.waitForTimeout(1200); await a.shot('j6-1-20-photos'); say('J6 before:', (await text('.work')).slice(0, 600));
const [ms] = await timed(async () => { await p.getByTestId('run').click(); await p.locator('.done').waitFor({ timeout: 120000 }); });
say('J6 compress 20 ms', ms); await p.waitForTimeout(600); await a.shot('j6-2-done'); say('J6 done:', (await text('.done')).slice(0, 700));
// --- job 5: OCR an Arabic photo
await a.go('ar/ocr-image/'); await p.waitForTimeout(500); await a.shot('j5-1-ocr-empty'); say('J5 empty:', (await text('.page')).slice(0, 500));
say('LOG', a.log);
await a.close();
