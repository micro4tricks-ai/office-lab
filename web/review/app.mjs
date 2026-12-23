// Review helper (docs/QUALITY-REVIEW.md): starts the real desktop app on the app build and hands
// back its window, with a size, a language and a theme. Not part of the app.
import { _electron } from 'playwright/test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const web = resolve(here, '..');
export const desktop = resolve(web, '../apps/desktop');
export const shots = resolve(web, '../docs/quality-review');
export const fx = (name) => join(web, 'tests/fixtures', name);
mkdirSync(shots, { recursive: true });

export async function launch({ width = 1600, height = 1000, lang = 'ar', theme = 'light', env = {}, args = [] } = {}) {
	const data = mkdtempSync(join(tmpdir(), 'rozma-review-'));
	const t0 = Date.now();
	const app = await _electron.launch({
		executablePath: process.env.APP_EXECUTABLE ?? createRequire(join(desktop, 'package.json'))('electron'),
		args: [...(process.env.APP_EXECUTABLE ? [] : [desktop]), ...args],
		cwd: desktop,
		env: { ...process.env, OFFICE_LAB_USER_DATA: data, OFFICE_LAB_MODELS: join(web, 'static/models'), ...env }
	});
	const page = await app.firstWindow();
	await page.waitForURL(/\/ar\/$/);
	await page.locator('.shelves[style]').waitFor();
	const started = Date.now() - t0;
	await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [width, height]);
	if (theme !== 'light' || lang !== 'ar') {
		await page.evaluate(([th, l]) => (th !== 'light' && localStorage.setItem('theme', th), localStorage.setItem('lang', l)), [theme, lang]);
		await page.goto(`app://office-lab/${lang}/`);
		await page.locator('.shelves[style]').waitFor();
	}
	await page.waitForTimeout(400);
	// What the app saves goes to a folder, with no dialog.
	const saved = mkdtempSync(join(tmpdir(), 'rozma-saved-'));
	await app.evaluate(({ session }, folder) => {
		globalThis.saved = [];
		let n = 0;
		session.defaultSession.on('will-download', (_e, item) => {
			const path = `${folder}\\${++n}-${item.getFilename()}`;
			item.setSavePath(path);
			item.once('done', (_d, state) => state === 'completed' && globalThis.saved.push(path));
		});
	}, saved);
	const log = [];
	page.on('console', (m) => ['error', 'warning'].includes(m.type()) && log.push(`${m.type()}: ${m.text().slice(0, 300)}`));
	page.on('pageerror', (e) => log.push(`pageerror: ${String(e).slice(0, 300)}`));
	return {
		app,
		page,
		started,
		log,
		saved,
		go: (path) => page.goto(`app://office-lab/${path}`),
		shot: (name, opts = {}) => page.screenshot({ path: join(shots, `${name}.png`), ...opts }),
		savedFiles: () => app.evaluate(() => globalThis.saved),
		async close() {
			await app.close().catch(() => {});
			rmSync(data, { recursive: true, force: true, maxRetries: 5 });
		}
	};
}

/** Milliseconds a step took. */
export async function timed(work) {
	const t = performance.now();
	const value = await work();
	return [Math.round(performance.now() - t), value];
}
