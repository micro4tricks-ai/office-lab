import { expect, test } from '@playwright/test';
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** What only matters inside the apps: what the built-in browser can do, and that the page is shut in. */
const fx = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

test('what this shell can do', async ({ page }, info) => {
	const can = await page.evaluate(async () => {
		const g = globalThis as unknown as Record<string, any>;
		const video = async (codec: string) => {
			try {
				return (await VideoEncoder.isConfigSupported({ codec, width: 1280, height: 720, bitrate: 2e6, framerate: 30 })).supported ?? false;
			} catch {
				return false;
			}
		};
		const audio = async (codec: string) => {
			try {
				return (await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 })).supported ?? false;
			} catch {
				return false;
			}
		};
		const gpu = await Promise.race([g.navigator.gpu?.requestAdapter?.() ?? null, new Promise((r) => setTimeout(() => r(null), 5000))]).catch(() => null);
		const cache = await (async () => {
			try {
				const c = await caches.open('probe');
				await c.put(location.origin + '/probe', new Response('x'));
				return true;
			} catch (e) {
				return String(e);
			}
		})();
		return {
			origin: location.origin,
			browser: navigator.userAgent,
			secure: isSecureContext,
			isolated: crossOriginIsolated,
			cores: navigator.hardwareConcurrency,
			memoryGB: g.navigator.deviceMemory,
			encode: typeof VideoEncoder === 'undefined' ? 'none' : { h264: await video('avc1.42001f'), vp9: await video('vp09.00.10.08'), av1: await video('av01.0.04M.08') },
			encodeAudio: typeof AudioEncoder === 'undefined' ? 'none' : { aac: await audio('mp4a.40.2'), opus: await audio('opus') },
			webgpu: !!gpu,
			offscreen: typeof OffscreenCanvas !== 'undefined',
			chromeTranslator: !('Translator' in globalThis)
				? 'none'
				: await Promise.race([
						g.Translator.availability({ sourceLanguage: 'en', targetLanguage: 'ar' }).catch((e: unknown) => String(e)),
						new Promise((r) => setTimeout(() => r('no answer in 5 s'), 5000))
					]),
			camera: !!navigator.mediaDevices?.getUserMedia,
			share: typeof navigator.share === 'function',
			cacheStorage: cache,
			serviceWorkers: (await navigator.serviceWorker?.getRegistrations?.().catch(() => []))?.length ?? 0
		};
	});
	console.log('SHELL', JSON.stringify(can));
	info.annotations.push({ type: 'shell', description: JSON.stringify(can) });
	expect(can.secure).toBe(true);
	expect(can.serviceWorkers).toBe(0);
});

test('opens on the Arabic home page', async ({ page }) => {
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('روزمة');
	if (process.env.APP_SHELL !== 'android') await page.screenshot({ path: `app-results/shots/${process.env.APP_NAME ?? 'desktop'}.png` });
});

test('look-alike tools are one tool each; the old pages still open', async ({ page }) => {
	// Home has one Compress PDF and one text-from-PDF (the owner's decision, 2026-12-22).
	await page.goto('ar/');
	await expect(page.locator('a[href$="/compress-pdf/"]').first()).toBeVisible();
	await expect(page.locator('a[href$="/compress-pdf-strong/"], a[href$="/ocr-pdf-server/"]')).toHaveCount(0);
	// On the computer Compress PDF also offers the helper program's two choices; not on the phone.
	await page.goto('en/compress-pdf/');
	await page.getByTestId('file-input').setInputFiles(fx('pdf/text3.pdf'));
	const level = page.locator('#opt-level');
	if (process.env.APP_SHELL === 'android') {
		await expect(level.locator('option')).toHaveCount(3);
	} else {
		await expect(level.locator('option[value="target"]')).toHaveCount(1);
		await level.selectOption('target');
		await expect(page.locator('#opt-target_mb')).toBeVisible();
	}
	// A link, a saved chain or an old shortcut to the old tool still lands on a working page.
	await page.goto('en/ocr-pdf-server/');
	await expect(page.getByTestId('file-input')).toBeAttached();
});

test('the page has no Node and cannot send anything out', async ({ page }) => {
	expect(await page.evaluate(() => ['require', 'process', 'module'].filter((k) => k in globalThis))).toEqual([]);
	expect(await page.evaluate(() => fetch('https://example.com/', { mode: 'no-cors' }).then(() => 'sent', () => 'blocked'))).toBe('blocked');
});

test('MP4 conversion makes a real MP4', async ({ page }) => {
	await page.goto('en/video-to-mp4/');
	await page.getByTestId('file-input').setInputFiles(fx('media/clip.webm'));
	await page.getByTestId('run').click();
	await expect(page.locator('[data-status="done"]')).toHaveCount(1, { timeout: 90_000 });
	const dl = page.waitForEvent('download');
	await page.getByRole('button', { name: /^Save (?!all)/ }).first().click();
	const bytes = readFileSync((await (await dl).path())!);
	const input = new Input({ source: new BlobSource(new Blob([new Uint8Array(bytes)])), formats: ALL_FORMATS });
	const codec = await (await input.getPrimaryVideoTrack())!.getCodec();
	console.log('MP4 codec', codec, bytes.length);
	expect(['avc', 'vp9', 'av1', 'hevc']).toContain(codec);
});

test('after a merge: no size bars, the tools that follow a merge, and where the file went', async ({ page }) => {
	test.skip(process.env.APP_SHELL === 'android', 'the phone says where it saved in a toast');
	await page.goto('en/merge-pdf/');
	await page.getByTestId('file-input').setInputFiles([fx('pdf/text3.pdf'), fx('pdf/photo.pdf')]);
	await page.getByTestId('run').click();
	await expect(page.locator('.done')).toBeVisible();
	await expect(page.locator('.done .bars')).toHaveCount(0);
	expect((await page.locator('.nexttools [data-tool]').evaluateAll((a) => a.map((x) => (x as HTMLElement).dataset.tool))).slice(0, 3)).toEqual(['organize-pdf', 'compress-pdf', 'pdf-page-numbers']);
	const dl = page.waitForEvent('download');
	await page.getByRole('button', { name: /^Save / }).first().click();
	await dl;
	await expect(page.getByTestId('saved-where')).toContainText('Saved in the folder');
});

test('a big file is saved whole', async ({ page }) => {
	await page.goto('en/create-zip/');
	const body = Buffer.alloc((process.env.APP_SHELL === 'android' ? 12 : 60) * 1024 * 1024);
	for (let i = 0; i < body.length; i += 4) body.writeUInt32LE(Math.imul(i, 2654435761) >>> 0, i);
	const path = join(mkdtempSync(join(tmpdir(), 'office-lab-big-')), 'big.bin');
	writeFileSync(path, body);
	await page.getByTestId('file-input').setInputFiles(path);
	await page.getByTestId('run').click();
	await expect(page.locator('[data-status="done"]')).toHaveCount(1, { timeout: 90_000 });
	const dl = page.waitForEvent('download');
	await page.getByRole('button', { name: /^Save (?!all)/ }).first().click();
	const zip = readFileSync((await (await dl).path())!);
	const { unzipSync } = await import('fflate');
	const [out] = Object.values(unzipSync(new Uint8Array(zip)));
	expect(Buffer.from(out).equals(body)).toBe(true);
});

test('background of any object: works, or says why not, instead of hanging', async ({ page }) => {
	test.setTimeout(240_000);
	await page.goto('en/remove-background/');
	await page.getByTestId('file-input').setInputFiles(fx('ai/portrait.jpg'));
	await page.getByLabel('What is in the picture').selectOption('any');
	const start = Date.now();
	await page.getByTestId('run').click();
	const end = page.locator('[data-status="done"], [data-status="error"]');
	await expect(end).toHaveCount(1, { timeout: 200_000 });
	// Depends on the graphics card, so the outcome is recorded, not required (docs/APPS-STAGE-0.md).
	console.log('ANY-OBJECT', await end.getAttribute('data-status'), `${Math.round((Date.now() - start) / 1000)} s`);
});

test('saving beside a file of the same name that is not ours', async ({ page }) => {
	test.skip(process.env.APP_SHELL !== 'android', 'the other systems ask where to save');
	const { execFileSync } = await import('node:child_process');
	const sh = (cmd: string) => execFileSync('adb', ['shell', cmd]).toString();
	const dir = '/sdcard/Documents/Rozma';
	sh(`mkdir -p '${dir}' && echo theirs > '${dir}/alpha.jpg'`);
	await page.goto('en/convert-to-jpg/');
	await page.getByTestId('file-input').setInputFiles([fx('images/alpha.png')]);
	await page.getByTestId('run').click();
	await page.getByRole('button', { name: /^Save (?!all)/ }).first().click();
	await expect.poll(() => sh(`ls -1 '${dir}'`).split(/\r?\n/).filter(Boolean).sort(), { timeout: 20_000 }).toEqual(['alpha (2).jpg', 'alpha.jpg']);
	expect(sh(`cat '${dir}/alpha.jpg'`).trim()).toBe('theirs');
});

test('the live camera opens in the Scanner on Android', async ({ page }) => {
	test.skip(process.env.APP_SHELL !== 'android', 'the website run plays a film into the camera');
	const { execFileSync } = await import('node:child_process');
	execFileSync('adb', ['shell', 'pm grant io.github.micro4tricks_ai.rozma android.permission.CAMERA']);
	await page.goto('ar/scan/');
	await expect(page.getByTestId('scan-video')).toHaveAttribute('data-live', 'true', { timeout: 40_000 });
	await expect.poll(() => page.getByTestId('scan-video').evaluate((v: HTMLVideoElement) => v.videoWidth), { timeout: 20_000 }).toBeGreaterThan(0);
});

/** The tools that ran on the server and now run in the desktop app itself (apps/desktop/local.mjs). */
test.describe('web pages to PDF and pictures, inside the app', () => {
	test.skip(process.env.APP_SHELL === 'android', 'desktop only');
	const pdfText = async (bytes: Buffer) => {
		const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
		const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
		const items = (await (await doc.getPage(1)).getTextContent()).items;
		const raw = items.map((i) => ('str' in i ? i.str : '')).join(' ');
		// Chromium writes Arabic as joined letter shapes, last letter first: read it back as letters.
		const text = raw + ' ' + [...raw.normalize('NFKC').replace(/ی/g, 'ي').replace(/\s/g, '')].reverse().join('');
		return { pages: doc.numPages, text };
	};
	/** A small site on this computer; notes which pages were asked for. */
	async function site(html: string) {
		const { createServer } = await import('node:http');
		const asked: string[] = [];
		const server = createServer((req, res) => {
			asked.push(req.url ?? '');
			res.setHeader('content-type', 'text/html; charset=utf-8');
			res.end(html);
		});
		await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
		const { port } = server.address() as { port: number };
		return { url: `http://127.0.0.1:${port}/`, asked, close: () => server.close() };
	}

	test('a saved HTML page becomes a PDF, and cannot call anywhere', async ({ page }) => {
		const spy = await site('x');
		// WebRTC does not pass where requests are stopped: listen for it on its own.
		const udp = (await import('node:dgram')).createSocket('udp4');
		let packets = 0;
		udp.on('message', () => packets++);
		await new Promise<void>((r) => udp.bind(0, '127.0.0.1', r));
		const rtc = `try{const c=new RTCPeerConnection({iceServers:[{urls:"stun:127.0.0.1:${udp.address().port}"}]});c.createDataChannel("x");c.createOffer().then((o)=>c.setLocalDescription(o))}catch{}`;
		const wait = '<script>window.PagedConfig={};setTimeout(()=>document.documentElement.dataset.paged="done",4000)</script>';
		const html = `<!doctype html><meta charset="utf-8"><body dir="rtl"><h1>تقرير الصيانة</h1><img src="${spy.url}pixel.png">${wait}<script>${rtc}</script><script>new WebSocket("${spy.url}".replace("http","ws")).onerror=()=>{}</script><script>fetch("${spy.url}secret?" + document.body.innerText);document.body.append(" node:" + typeof require + typeof process)</script>`;
		await page.goto('en/html-to-pdf/');
		await page.getByTestId('file-input').setInputFiles([{ name: 'page.html', mimeType: 'text/html', buffer: Buffer.from(html) }]);
		await page.getByTestId('run').click();
		await expect(page.locator('[data-status="done"]')).toBeVisible({ timeout: 50_000 });
		const dl = page.waitForEvent('download');
		await page.getByRole('button', { name: /^Save (?!all)/ }).first().click();
		const file = await dl;
		expect(file.suggestedFilename()).toBe('page.pdf');
		const { text } = await pdfText(readFileSync((await file.path())!));
		expect(text).toContain('الصيانة');
		expect(text).toContain('undefinedundefined');
		expect(spy.asked).toEqual([]);
		expect(packets).toBe(0);
		udp.close();
		spy.close();
	});

	test('a web address becomes a PDF and a whole-page picture', async ({ page }) => {
		const web = await site('<!doctype html><meta charset="utf-8"><body style="margin:0"><h1>صفحة ويب</h1><div style="height:3000px;background:linear-gradient(red,blue)"></div><p>آخر الصفحة</p>');
		await page.goto('en/url-to-pdf/');
		await page.getByTestId('web-url').fill(web.url);
		await page.getByRole('button', { name: 'Convert' }).click();
		await expect(page.getByTestId('web-result')).toBeVisible({ timeout: 50_000 });
		const dl = page.waitForEvent('download');
		await page.getByTestId('web-result').getByRole('button').click();
		const { pages, text } = await pdfText(readFileSync((await (await dl).path())!));
		expect(text).toContain('صفحة');
		expect(pages).toBeGreaterThan(2);

		await page.goto('en/url-to-image/');
		await page.getByTestId('web-url').fill(web.url);
		await page.getByRole('button', { name: 'Convert' }).click();
		const img = page.getByTestId('web-result').locator('img');
		await expect(img).toBeVisible({ timeout: 50_000 });
		const size = await img.evaluate(async (i: HTMLImageElement) => (await i.decode(), [i.naturalWidth, i.naturalHeight]));
		expect(size[0]).toBe(1366);
		expect(size[1]).toBeGreaterThan(3000);
		web.close();
	});

	test('a page that is not there, and an address that is not the web, are explained', async ({ page }) => {
		await page.goto('en/url-to-pdf/');
		await page.getByTestId('web-url').fill('http://127.0.0.1:9/');
		await page.getByRole('button', { name: 'Convert' }).click();
		await expect(page.getByRole('alert')).toContainText('could not be opened', { timeout: 30_000 });
		const codes = await page.evaluate(async () => {
			const out: number[] = [];
			for (const url of ['file:///C:/Windows/win.ini', 'app://office-lab/ar/', 'http://a:b@127.0.0.1/', 'x']) {
				const f = new FormData();
				f.append('url', url);
				f.append('options', '{}');
				out.push((await fetch('/api/convert/url-to-pdf', { method: 'POST', body: f })).status);
			}
			out.push((await fetch('/api/convert/constructor', { method: 'POST', body: new FormData() })).status);
			return out;
		});
		expect(codes).toEqual([422, 422, 422, 422, 404]);
	});
});

test('"report a problem" opens an issue that names the version and the system, and nothing else', async ({ page }) => {
	await page.goto('ar/settings/');
	const link = new URL((await page.getByTestId('report').getAttribute('href'))!);
	expect(link.origin + link.pathname).toBe('https://github.com/micro4tricks-ai/office-lab/issues/new');
	expect([...link.searchParams.keys()].sort()).toEqual(['device', 'template']);
	expect(link.searchParams.get('device')).toMatch(/^Rozma \d+\.\d+\.\d+, (Windows|Linux|Android)$/);
});
