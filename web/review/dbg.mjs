import { launch, fx } from './app.mjs';
const a = await launch({ width: 1366, height: 768 }); const p = a.page;
await a.app.evaluate(({ session }) => { globalThis.ev = []; session.defaultSession.on('will-download', (_e, item) => { globalThis.ev.push('will ' + item.getFilename() + ' ' + item.getSavePath()); item.on('done', (_d, s) => globalThis.ev.push('done ' + s)); }); });
await a.go('ar/compress-pdf/'); await p.getByTestId('file-input').setInputFiles(fx('pdf/photo.pdf')); await p.getByTestId('run').click(); await p.locator('.done').waitFor();
console.log(await p.locator('.done button, .done a').evaluateAll((b) => b.map((x) => x.tagName + ':' + (x.getAttribute('aria-label') || x.textContent.trim()).slice(0, 25))));
await p.getByRole('button', { name: /^حفظ/ }).first().click(); await p.waitForTimeout(3000);
console.log(await a.app.evaluate(() => [globalThis.ev, globalThis.saved])); console.log(a.log);
await a.close();
