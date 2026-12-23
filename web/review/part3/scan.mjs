// Job 1 and the scanner review, at one size: node review/part3/scan.mjs 1366 768
import { launch, fx, timed, say } from './lib.mjs';
const [w, h] = [Number(process.argv[2] ?? 1366), Number(process.argv[3] ?? 768)];
const tag = `scan-${w}x${h}`;
const a = await launch({ width: w, height: h });
const p = a.page;
const five = ['tilted-1', 'shadow-1', 'lowlight-1', 'darktable-1', 'white-1'].map((n) => fx(`scan/${n}.jpg`));
const idle = () => p.waitForFunction(() => !document.querySelector('.lookc[disabled]') && !document.querySelector('.pg .wait'), null, { timeout: 120000 });
const thumbs = () => p.evaluate(async () => Promise.all([...document.querySelectorAll('[data-testid=scan-page]')].map(async (el) => { const img = el.querySelector('img'); if (!img) return el.dataset.page + ':none'; const b = await (await fetch(img.src)).arrayBuffer(); const d = new Uint8Array(await crypto.subtle.digest('SHA-1', b)); return el.dataset.page.slice(0, 4) + ':' + [...d.slice(0, 4)].map((x) => x.toString(16).padStart(2, '0')).join(''); })));
const order = () => p.locator('[data-testid=scan-page]').evaluateAll((els) => els.map((e) => e.dataset.page.slice(0, 4)));
const side = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.main,.page,.work,.stage')].some((x) => x.scrollWidth > x.clientWidth + 2 && getComputedStyle(x).overflowX !== 'hidden' && getComputedStyle(x).overflowX !== 'clip'));
const btns = (sel) => p.locator(sel).evaluateAll((b) => b.filter((x) => x.getBoundingClientRect().width).map((x) => (x.getAttribute('aria-label') || x.textContent.trim()).slice(0, 30) + (x.disabled ? '(off)' : '')));

// --- job 1, counted
let steps = 0;
await p.getByTestId('scan-door').click(); steps++; // 1: the scanner door on Home
await p.locator('.thead, .scan').first().waitFor();
await p.waitForTimeout(600);
await a.shot(`${tag}-1-start`);
say('start screen:', (await a.text()).slice(0, 400));
say('start buttons:', await btns('.page button, .page a'));
await p.getByTestId('scan-input').waitFor({ state: 'attached', timeout: 30000 });
const [ms5] = await timed(async () => { await p.getByTestId('scan-input').setInputFiles(five); await p.waitForFunction(() => document.querySelectorAll('[data-testid=scan-page]').length >= 5 && !document.querySelector('.pg .wait'), null, { timeout: 120000 }); }); steps++; // 2: choose pictures (button + picking in the file window counted as one)
const [msLooks] = await timed(() => p.waitForFunction(() => document.querySelectorAll('.lookpic img').length >= 5, null, { timeout: 120000 }).catch(() => say('LOOK PREVIEWS NEVER CAME')));
say('FIVE PICTURES IN ms', ms5, 'look previews after ms', msLooks, 'sideways', await side());
await p.waitForTimeout(400);
await a.shot(`${tag}-2-review`);
say('review text:', (await a.text()).slice(0, 600));
const t0 = await thumbs();
say('thumbs', t0);

// --- look for all pages
const plain = process.argv[4] === 'plain';
say('size estimate before export:', await p.getByTestId('scan-size').innerText());
for (const look of plain ? [] : ['gray', 'bw']) {
	const before = await thumbs();
	const [msL] = await timed(async () => { await p.locator(`[data-look="${look}"]`).click(); await p.waitForTimeout(300); await idle(); });
	await p.waitForTimeout(500);
	const after = await thumbs();
	say(`look ${look}: ms`, msL, 'pages changed', after.filter((x, i) => x !== before[i]).length, 'of', after.length, 'chosen mark', await p.locator('.lookc.on').evaluateAll((e) => e.map((x) => x.dataset.look)));
	await a.shot(`${tag}-3-look-${look}`);
}

// --- export with look bw (job 1 goes on)
const exportBtn = p.locator('.cta .btn.big');
if (w < 600) await p.evaluate(() => document.querySelector('.main')?.scrollTo(0, 99999));
await p.waitForTimeout(300);
await a.shot(`${tag}-4-bottom`);
await exportBtn.click(); steps++; // 3: Export
await p.locator('.dialog').waitFor();
await p.waitForTimeout(500);
await a.shot(`${tag}-5-export-dialog`);
say('export dialog:', (await a.text('.dialog')).slice(0, 500));
const [msX] = await timed(async () => { await p.locator('.dialog .btn.big.wide').click(); await p.locator('.done').waitFor({ timeout: 180000 }); }); steps++; // 4: Create PDF
say('EXPORT ms', msX);
await p.waitForTimeout(800);
await a.shot(`${tag}-6-done`);
say('done:', (await a.text('.page')).slice(0, 700));
say('next tools:', await p.locator('.nexttools [data-tool]').evaluateAll((e) => e.map((x) => x.dataset.tool)));
await p.locator('.done .acts .btn.act').click(); steps++; // 5: Save
await p.waitForTimeout(2500);
say('JOB1 STEPS', steps, 'saved', await a.savedFiles());
say('after save:', (await a.text('[data-testid=saved-where]')));
await a.shot(`${tag}-7-saved`);

// --- back to the pages: three dots, move, turn, delete
await p.locator('.side .btn.ghost').first().click(); // add more → review
await p.locator('[data-testid=scan-page]').first().waitFor();
await idle();
say('order 0', await order());
if (plain) { const before = await thumbs(); await p.locator('[data-look="gray"]').click(); await p.waitForTimeout(300); await idle(); await p.waitForTimeout(500); const after = await thumbs(); say('look gray (after first export): pages changed', after.filter((x, i) => x !== before[i]).length, 'mark', await p.locator('.lookc.on').evaluateAll((e) => e.map((x) => x.dataset.look))); await a.shot(`${tag}-3-look-gray`); say('size estimate gray:', await p.getByTestId('scan-size').innerText()); }
if (w >= 600) {
	// drag page 1 onto page 3 with the mouse
	const b1 = await p.locator('[data-testid=scan-page]').nth(0).boundingBox(); const b3 = await p.locator('[data-testid=scan-page]').nth(2).boundingBox();
	await p.mouse.move(b1.x + b1.width / 2, b1.y + 60); await p.mouse.down(); await p.mouse.move(b1.x + b1.width / 2 + 20, b1.y + 70, { steps: 4 }); await p.mouse.move(b3.x + b3.width / 2, b3.y + 70, { steps: 12 }); await p.waitForTimeout(200); await a.shot(`${tag}-8-dragging`); await p.mouse.up();
	await p.waitForTimeout(500);
	say('order after drag 1→3', await order(), 'editor opened by mistake:', await p.locator('.scan').count());
}
// three dots on page 2
await p.locator('.pg .dots').nth(1).click(); await p.waitForTimeout(300);
await a.shot(`${tag}-9-dots`);
say('dots buttons:', await btns(w < 600 ? '.bigacts button' : '.pg .pga button'));
if (w < 600) say('phone: big page shows', await p.locator('.which').innerText(), ' | pga under strip page:', await p.locator('.pgrid .pga').count());
const acts = w < 600 ? p.locator('.bigacts button') : p.locator('.pg .pga button');
const oB = await order(); await acts.nth(5).click(); await p.waitForTimeout(500); say('move later:', oB, '→', await order());
const tB = await thumbs(); await acts.nth(2).click(); await p.waitForTimeout(400); await idle(); await p.waitForTimeout(400); const tA = await thumbs(); say('turn: pages changed', tA.filter((x, i) => x !== tB[i]).length);
await acts.nth(3).click(); await p.locator('.dialog').waitFor(); await a.shot(`${tag}-10-delete-ask`); say('delete dialog:', await a.text('.dialog'));
await p.locator('.dialog .btn.danger').click(); await p.waitForTimeout(700); say('after delete pages', (await order()).length, 'header', await a.text('.thead'));
say('look mark after delete (was bw):', await p.locator('.lookc.on').evaluateAll((e) => e.map((x) => x.dataset.look)));

// --- add pages after a look was chosen: up to 12
await p.locator('.pg.add').click(); await p.waitForTimeout(800);
await a.shot(`${tag}-11-add`);
const more = ['tilted-2', 'shadow-2', 'lowlight-2', 'darktable-2', 'white-2', 'tilted-3', 'shadow-3', 'white-3'].map((n) => fx(`scan/${n}.jpg`));
const [ms8] = await timed(async () => { await p.getByTestId('scan-input').setInputFiles(more); await p.waitForFunction(() => document.querySelectorAll('[data-testid=scan-page]').length >= 12 && !document.querySelector('.pg .wait'), null, { timeout: 180000 }).catch(() => say('12 PAGES NEVER SHOWN; view:', location.href)); });
await p.waitForTimeout(600);
say('8 more in ms', ms8, 'pages now', (await order()).length, 'sideways', await side());
say('look mark after adding (was bw for all):', await p.locator('.lookc.on').evaluateAll((e) => e.map((x) => x.dataset.look)));
await idle().catch(() => {}); await p.waitForTimeout(1500);
await a.shot(`${tag}-12-twelve`);
await a.shot(`${tag}-12-twelve-full`, { fullPage: true });
// export 12 as they are (4 bw + 8 new), high quality
if (w < 600) await p.evaluate(() => document.querySelector('.main')?.scrollTo(0, 99999));
await exportBtn.click(); await p.locator('.dialog').waitFor();
const [ms12] = await timed(async () => { await p.locator('.dialog .btn.big.wide').click(); await p.locator('.done').waitFor({ timeout: 240000 }); });
say('EXPORT 12 ms', ms12); await p.waitForTimeout(500);
await p.locator('.done .acts .btn.act').click(); await p.waitForTimeout(2500);
await a.shot(`${tag}-13-done12`);
say('SAVED', JSON.stringify(await a.savedFiles()));
say('LOG', a.log.slice(0, 8));
await a.close();
