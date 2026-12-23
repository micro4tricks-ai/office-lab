import { launch, fx } from './app.mjs';
const say = (...x) => console.log(...x);
// phone, with some history
let a = await launch({ width: 360, height: 800 }); let p = a.page;
const text = async (sel = '.main') => (await p.locator(sel).first().innerText().catch(() => '(none)')).replace(/\n+/g, ' | ').slice(0, 900);
await a.go('ar/compress-pdf/'); await a.shot('m-tool-empty'); await p.getByTestId('file-input').setInputFiles(fx('pdf/photo.pdf')); await p.waitForTimeout(700); await a.shot('m-tool-file');
await p.getByTestId('run').click(); await p.locator('.done').waitFor(); await p.waitForTimeout(600); await a.shot('m-tool-done');
await a.go('ar/scan/'); await p.getByTestId('scan-input').setInputFiles([fx('scan/tilted-1.jpg'), fx('scan/shadow-1.jpg')]); await p.waitForFunction(() => document.querySelectorAll('[data-testid=scan-page]').length >= 2); await p.waitForTimeout(1500);
await p.getByRole('button', { name: 'تصدير' }).click(); await p.waitForTimeout(900); await a.shot('m-scan-export'); say('[export]', await text('.dialog, .main'));
await a.go('ar/files/'); await p.waitForTimeout(900); await a.shot('m-files'); say('[files]', await text());
await a.go('ar/pipelines/'); await p.waitForTimeout(900); await a.shot('m-chains'); say('[chains]', await text());
await a.go('ar/settings/'); await p.waitForTimeout(900); await a.shot('m-settings', { fullPage: false }); say('[settings]', (await p.locator('.main').innerText()).replace(/\n+/g, ' | ').slice(0, 2500));
await a.close();
a = await launch({ width: 1366, height: 768, theme: 'dark' }); p = a.page; await a.shot('d-home-dark'); await a.go('ar/sign-pdf/'); await p.getByTestId('file-input').setInputFiles(fx('pdf/text3.pdf')); await p.waitForTimeout(900); await a.shot('d-sign-dark'); await a.close();
a = await launch({ width: 1366, height: 768, lang: 'en' }); p = a.page; await a.shot('d-home-en'); await a.go('en/settings/'); await p.waitForTimeout(700); await a.shot('d-settings-en'); await a.go('en/pipelines/'); await p.waitForTimeout(700); await a.shot('d-chains-en'); await a.go('en/files/'); await p.waitForTimeout(700); await a.shot('d-files-en'); await a.close();
