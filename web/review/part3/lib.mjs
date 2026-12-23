// Part 3 tester's helper: the same launch as ../app.mjs, but it does not hang on a phone in English/dark,
// and pictures always go to docs/quality-review/part3/.
import { _electron } from 'playwright/test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { web, desktop, shots, fx, timed } from '../app.mjs';
export { web, fx, timed };
export const out = join(shots, 'part3');
mkdirSync(out, { recursive: true });
export const PACKS = { OFFICE_LAB_ONLY_PACKS: '1', OFFICE_LAB_PACK_FILES: 'C:/Users/Admin/office-lab-packs', OFFICE_LAB_ENGINES: 'C:/Users/Admin/office-lab-packs/engines' };
export const say = (...x) => console.log(...x);

export async function launch({ width = 1366, height = 768, lang = 'ar', theme = 'light', env = {}, args = [], keepData = null } = {}) {
	const data = keepData ?? mkdtempSync(join('E:/Projects/office-lab-tmp', 'data-'));
	const t0 = Date.now();
	const app = await _electron.launch({
		executablePath: createRequire(join(desktop, 'package.json'))('electron'),
		args: [desktop, ...args],
		cwd: desktop,
		env: { ...process.env, OFFICE_LAB_USER_DATA: data, OFFICE_LAB_MODELS: join(web, 'static/models'), ...env }
	});
	const page = await app.firstWindow();
	await page.waitForURL(/\/ar\/$/);
	await page.locator('.shelves[style]').waitFor({ state: 'attached' });
	const started = Date.now() - t0;
	await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [width, height]);
	if (theme !== 'light' || lang !== 'ar') {
		await page.evaluate(([th, l]) => (th !== 'light' && localStorage.setItem('theme', th), localStorage.setItem('lang', l)), [theme, lang]);
		await page.goto(`app://office-lab/${lang}/`);
		await page.locator('.shelves[style]').waitFor({ state: 'attached' });
	}
	await page.waitForTimeout(500);
	const saved = mkdtempSync(join('E:/Projects/office-lab-tmp', 'saved-'));
	await app.evaluate(({ session }, folder) => {
		globalThis.saved = [];
		let n = 0;
		session.defaultSession.on('will-download', (_e, item) => {
			const path = `${folder}\\${++n}-${item.getFilename()}`;
			item.setSavePath(path);
			item.once('done', (_d, state) => state === 'completed' && globalThis.saved.push(path));
		});
	}, saved.replaceAll('/', '\\'));
	const log = [];
	page.on('console', (m) => ['error', 'warning'].includes(m.type()) && log.push(`${m.type()}: ${m.text().slice(0, 300)}`));
	page.on('pageerror', (e) => log.push(`pageerror: ${String(e).slice(0, 300)}`));
	return {
		app, page, started, log, saved, data,
		go: (path) => page.goto(`app://office-lab/${path}`),
		shot: (name, opts = {}) => page.screenshot({ path: join(out, `${name}.png`), ...opts }),
		savedFiles: () => app.evaluate(() => globalThis.saved),
		text: async (sel = '.page') => (await page.locator(sel).first().innerText().catch(() => '(none)')).replace(/\n+/g, ' | '),
		async close(keep = false) {
			await app.close().catch(() => {});
			if (!keep) rmSync(data, { recursive: true, force: true, maxRetries: 5 });
		}
	};
}
