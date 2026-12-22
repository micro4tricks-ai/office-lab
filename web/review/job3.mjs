import { launch, fx } from './app.mjs';
const a = await launch({ width: 1366, height: 768 }); const p = a.page; const say = (...x) => console.log(...x);
const text = async (sel = '.page') => (await p.locator(sel).first().innerText().catch(() => '(none)')).replace(/\n+/g, ' | ').slice(0, 800);
const step = async (name) => { await p.waitForTimeout(900); await a.shot(name); say(`\n[${name}]`, await text()); };
await a.go('ar/sign-pdf/'); await p.getByTestId('file-input').setInputFiles(fx('pdf/text3.pdf')); await step('j3-1-sign-open');
say('buttons:', await p.locator('.page button:visible').evaluateAll((b) => b.map((x) => (x.getAttribute('aria-label') || x.textContent.trim()).slice(0, 30))));
await a.close();
