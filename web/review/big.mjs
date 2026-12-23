import { launch, web } from './app.mjs'; import { join } from 'node:path';
const a = await launch({ width: 1366, height: 768 }); const p = a.page;
await a.go('ar/compress-pdf/'); const t = performance.now(); await p.getByTestId('file-input').setInputFiles(join(web, 'review/big.pdf')); await p.waitForTimeout(2500);
console.log(Math.round(performance.now() - t), (await p.locator('.page').innerText()).replace(/\n+/g, ' | ').slice(0, 420)); await a.shot('j8-10-too-big'); await a.close();
