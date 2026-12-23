// A picture of a website page: node review/site-shot.mjs <path> <out.png> [width] [height]  (needs the website build)
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
const [path, out, w = '1366', h = '900'] = process.argv.slice(2);
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4199', '--strictPort'], { env: { ...process.env, BASE_PATH: '' }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
await page.goto(`http://localhost:4199/${path}`);
await page.waitForTimeout(1500);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
server.kill();
