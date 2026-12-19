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
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('المعمل');
	if (process.env.APP_SHELL !== 'android') await page.screenshot({ path: `app-results/shots/${process.env.APP_NAME ?? 'desktop'}.png` });
});

test('the page has no Node and cannot send anything out', async ({ page }) => {
	expect(await page.evaluate(() => ['require', 'process', 'module'].filter((k) => k in globalThis))).toEqual([]);
	expect(await page.evaluate(() => fetch('https://example.com/', { mode: 'no-cors' }).then(() => 'sent', () => 'blocked'))).toBe('blocked');
});

test('MP4 conversion makes a real MP4', async ({ page }) => {
	await page.goto('en/video-to-mp4/');
	await page.getByTestId('file-input').setInputFiles(fx('media/clip.webm'));
	await page.getByRole('button', { name: 'Convert', exact: true }).click();
	await expect(page.locator('[data-status="done"]')).toHaveCount(1, { timeout: 90_000 });
	const dl = page.waitForEvent('download');
	await page.getByRole('button', { name: /^Download (?!all)/ }).first().click();
	const bytes = readFileSync((await (await dl).path())!);
	const input = new Input({ source: new BlobSource(new Blob([new Uint8Array(bytes)])), formats: ALL_FORMATS });
	const codec = await (await input.getPrimaryVideoTrack())!.getCodec();
	console.log('MP4 codec', codec, bytes.length);
	expect(['avc', 'vp9', 'av1', 'hevc']).toContain(codec);
});

test('a big file is saved whole', async ({ page }) => {
	await page.goto('en/create-zip/');
	const body = Buffer.alloc((process.env.APP_SHELL === 'android' ? 12 : 60) * 1024 * 1024);
	for (let i = 0; i < body.length; i += 4) body.writeUInt32LE(Math.imul(i, 2654435761) >>> 0, i);
	const path = join(mkdtempSync(join(tmpdir(), 'office-lab-big-')), 'big.bin');
	writeFileSync(path, body);
	await page.getByTestId('file-input').setInputFiles(path);
	await page.getByRole('button', { name: 'Convert', exact: true }).click();
	await expect(page.locator('[data-status="done"]')).toHaveCount(1, { timeout: 90_000 });
	const dl = page.waitForEvent('download');
	await page.getByRole('button', { name: /^Download (?!all)/ }).first().click();
	const zip = readFileSync((await (await dl).path())!);
	const { unzipSync } = await import('fflate');
	const [out] = Object.values(unzipSync(new Uint8Array(zip)));
	expect(Buffer.from(out).equals(body)).toBe(true);
});

test('remove the background of any object (WebGPU), or say plainly that it needs WebGPU', async ({ page }) => {
	test.setTimeout(600_000);
	const gpu = await page.evaluate(async () => !!(await (navigator as unknown as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu?.requestAdapter()));
	await page.goto('en/remove-background/');
	await page.getByTestId('file-input').setInputFiles(fx('ai/portrait.jpg'));
	await page.getByLabel('What is in the picture').selectOption('any');
	const start = Date.now();
	await page.getByRole('button', { name: 'Convert', exact: true }).click();
	if (gpu) await expect(page.locator('[data-status="done"]')).toHaveCount(1, { timeout: 560_000 });
	else await expect(page.getByText('This option needs a browser with WebGPU')).toBeVisible({ timeout: 30_000 });
	console.log('ANY-OBJECT', gpu ? `done in ${Math.round((Date.now() - start) / 1000)} s` : 'refused: no WebGPU');
});
