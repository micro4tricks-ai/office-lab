import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The engine packs and the 17 tools that need them, for real. Slow and large (1 GB of downloads), so
 * only when asked: ENGINES=1, with OFFICE_LAB_ENGINES=<a folder to unpack in, kept between runs> and
 * optionally OFFICE_LAB_PACK_FILES=<a folder with the files already downloaded>.
 */
test.skip(!process.env.ENGINES, 'ENGINES=1 runs these');
test.describe.configure({ mode: 'serial', timeout: 900_000 });

const fx = (name: string) => fileURLToPath(new URL(`../../../server/tests/fixtures/${name}`, import.meta.url));
type Pack = { id: string; state: string; source?: string; error?: string; size: number };
const packs = (page: Page) => page.evaluate(async () => (await (await fetch('/api/packs')).json()) as Pack[]);
const PACKS = (process.env.ENGINES === '1' ? 'docs,media,pdf,word,books,office' : (process.env.ENGINES ?? '')).split(',');

async function convert(page: Page, tool: string, file: string | { name: string; text: string }, options: object = {}) {
	const name = typeof file === 'string' ? basename(file) : file.name;
	const b64 = (typeof file === 'string' ? readFileSync(fx(file)) : Buffer.from(file.text)).toString('base64');
	const began = Date.now();
	const r = await page.evaluate(
		async ({ tool, name, b64, options }) => {
			const f = new FormData();
			f.append('file', new Blob([await (await fetch(`data:;base64,${b64}`)).arrayBuffer()]), name);
			f.append('options', JSON.stringify(options));
			const res = await fetch(`/api/convert/${tool}`, { method: 'POST', body: f });
			const bytes = new Uint8Array(await res.arrayBuffer());
			let s = '';
			for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
			return { status: res.status, b64: btoa(s), note: res.headers.get('x-office-lab-note') };
		},
		{ tool, name, b64, options }
	);
	const bytes = Buffer.from(r.b64, 'base64');
	console.log(`${tool} ${name} ${JSON.stringify(options)}: ${r.status} ${bytes.length} B ${((Date.now() - began) / 1000).toFixed(1)} s`);
	return { ...r, bytes, code: r.status === 200 ? '' : (JSON.parse(bytes.toString()).code as string) };
}
const pdf = async (bytes: Buffer) => PDFDocument.load(bytes, { updateMetadata: false });
const saysPdfA = (bytes: Buffer) => /pdfaid:part[>='"]+2/.test(bytes.toString('latin1'));
/** Kept for a look, and for veraPDF: docker run --rm -v <folder>:/d verapdf/cli /d/*.pdf */
function keep(name: string, bytes: Buffer) {
	mkdirSync('app-results/engines', { recursive: true });
	writeFileSync(`app-results/engines/${name}`, bytes);
}
const zipText = (bytes: Buffer, part: RegExp) =>
	Object.entries(unzipSync(bytes)).filter(([n]) => part.test(n)).map(([, b]) => new TextDecoder().decode(b)).join('');
const has = (id: string) => PACKS.includes(id);

test('each pack downloads, is checked and unpacked', async ({ page }) => {
	for (const id of PACKS) {
		const before = (await packs(page)).find((p) => p.id === id)!;
		if (before.state === 'ready') continue;
		const began = Date.now();
		await page.evaluate((id) => fetch(`/api/packs/${id}`, { method: 'POST' }), id);
		await expect
			.poll(async () => {
				const p = (await packs(page)).find((p) => p.id === id)!;
				return p.state === 'failed' ? `failed: ${p.error}` : p.state;
			}, { timeout: 600_000, intervals: [1000] })
			.toMatch(/ready|failed/);
		const after = (await packs(page)).find((p) => p.id === id)!;
		console.log(`pack ${id}: ${after.state} ${after.error ?? ''} in ${((Date.now() - began) / 1000).toFixed(0)} s`);
		expect(after.state, `${id} ${after.error}`).toBe('ready');
	}
});

test('pandoc', async ({ page }) => {
	test.skip(!has('docs'));
	const word = await convert(page, 'document-convert', 'notes.md', { to: 'docx' });
	expect(zipText(word.bytes, /word\/document\.xml/)).toMatch(/[\u0600-\u06ff]/);
	expect(zipText((await convert(page, 'latex-to-word', 'paper.tex')).bytes, /word\/document\.xml/).length).toBeGreaterThan(500);
	expect((await convert(page, 'word-to-latex', 'report.docx')).bytes.toString()).toContain('\\begin{document}');
	// The document may not pull in other files.
	const bad = await convert(page, 'document-convert', 'hostile.tex', { to: 'html' });
	expect(bad.bytes.toString()).not.toMatch(/root:|\[fonts\]/);
	expect((await convert(page, 'document-convert', 'notes.md', { to: 'md' })).code).toBe('bad-options');
});

test('FFmpeg', async ({ page }) => {
	test.skip(!has('media'));
	const mp4 = await convert(page, 'media-convert', 'clip.avi', { to: 'mp4', height: 360 });
	expect(mp4.bytes.subarray(4, 8).toString()).toBe('ftyp');
	expect((await convert(page, 'media-convert', 'voice.ogg', { to: 'mp3' })).bytes.length).toBeGreaterThan(1000);
	expect((await convert(page, 'media-convert', 'voice.ogg', { to: 'mp4' })).code).toBe('bad-options');
	expect((await convert(page, 'media-convert', { name: 'list.mp4', text: '#EXTM3U\n#EXTINF:1,\nfile:///etc/passwd\n' }, { to: 'mp4' })).code).toBe('corrupted');
});

test('Ghostscript and qpdf', async ({ page }) => {
	test.skip(!has('pdf'));
	const small = await convert(page, 'compress-pdf-strong', 'photo.pdf', { mode: 'target', target_mb: 0.3 });
	expect(small.bytes.length).toBeLessThanOrEqual(0.3 * 1024 * 1024);
	expect((await pdf(small.bytes)).getPageCount()).toBeGreaterThan(0);
	expect((await pdf((await convert(page, 'repair-pdf', 'damaged.pdf')).bytes)).getPageCount()).toBeGreaterThan(0);
	expect((await convert(page, 'compress-pdf-strong', 'locked.pdf')).code).toBe('password');
	const a = await convert(page, 'pdf-to-pdfa', 'text.pdf', { level: 'PDF/A-2b' });
	expect(saysPdfA(a.bytes)).toBe(true);
	expect((await pdf(a.bytes)).catalog.has(PDFName.of('OutputIntents'))).toBe(true);
	keep('gs-2b.pdf', a.bytes);
	keep('gs-1b.pdf', (await convert(page, 'pdf-to-pdfa', 'photo.pdf', { level: 'PDF/A-1b' })).bytes);
});

test('PDF to Word and Excel', async ({ page }) => {
	test.skip(!has('word'));
	expect(zipText((await convert(page, 'pdf-to-word', 'text.pdf')).bytes, /word\/document\.xml/).length).toBeGreaterThan(500);
	expect((await convert(page, 'pdf-to-word', 'locked.pdf')).code).toBe('password');
	const x = await convert(page, 'pdf-to-excel', 'text.pdf');
	if (x.status === 200) expect(Object.keys(unzipSync(x.bytes))).toContain('xl/workbook.xml');
	else expect(x.code).toBe('nothing');
});

test('calibre', async ({ page }) => {
	test.skip(!has('books'));
	const book = await convert(page, 'ebook-convert', 'notes.md'.replace('notes.md', 'report.docx'), { to: 'epub' });
	expect(zipText(book.bytes, /x?html$/).length).toBeGreaterThan(200);
	expect((await pdf((await convert(page, 'epub-to-pdf', 'hostile.epub')).bytes)).getPageCount()).toBeGreaterThan(0);
	expect(Object.keys(unzipSync((await convert(page, 'pdf-to-epub', 'text.pdf')).bytes))).toContain('META-INF/container.xml');
});

test('LibreOffice', async ({ page }) => {
	test.skip(!has('office'));
	expect((await pdf((await convert(page, 'word-to-pdf', 'report.docx')).bytes)).getPageCount()).toBeGreaterThan(0);
	expect((await pdf((await convert(page, 'powerpoint-to-pdf', 'slides.pptx')).bytes)).getPageCount()).toBeGreaterThan(0);
	const upright = (await pdf((await convert(page, 'excel-to-pdf', 'sales.xlsx')).bytes)).getPage(0);
	const wide = (await pdf((await convert(page, 'excel-to-pdf', 'sales.xlsx', { landscape: true })).bytes)).getPage(0);
	expect(upright.getHeight()).toBeGreaterThan(upright.getWidth());
	expect(wide.getWidth()).toBeGreaterThan(wide.getHeight());
	const a = await convert(page, 'word-to-pdf', 'report.docx', { pdfa: true });
	expect(saysPdfA(a.bytes)).toBe(true);
	keep('office-2b.pdf', a.bytes);
	expect((await convert(page, 'convert-to-pdf', { name: 'x.txt', text: 'مرحبا بالعالم' })).bytes.subarray(0, 4).toString()).toBe('%PDF');
});

test('the screens: a tool asks for its program, gets it, works; Settings deletes it', async ({ page }) => {
	test.skip(!has('docs') || !process.env.OFFICE_LAB_ONLY_PACKS, 'needs a computer where pandoc is not used from elsewhere');
	await page.evaluate(() => fetch('/api/packs/docs', { method: 'DELETE' }));
	await page.goto('en/document-convert/');
	await expect(page.getByTestId('pack')).toContainText('needs a free helper program');
	await expect(page.getByTestId('file-input')).toHaveCount(0);
	await page.getByRole('button', { name: /^Download \(4\d(\.\d)? MB\)/ }).click();
	await expect(page.getByTestId('file-input')).toBeAttached({ timeout: 180_000 });
	await page.getByTestId('file-input').setInputFiles([fx('notes.md')]);
	await page.getByTestId('run').click();
	await expect(page.locator('[data-status="done"]')).toBeVisible({ timeout: 60_000 });
	await page.goto('en/settings/');
	await expect(page.getByTestId('pack-docs')).toHaveAttribute('data-state', 'ready');
	await page.getByRole('button', { name: 'Delete Documents and LaTeX' }).click();
	await expect(page.getByTestId('pack-docs')).toHaveAttribute('data-state', 'none', { timeout: 30_000 });
});

test('a conversion can be stopped, and the next one works', async ({ page }) => {
	test.skip(!has('media'));
	// A long film, made here: two minutes of noise.
	const film = await convert(page, 'media-convert', 'clip.avi', { to: 'mp4', quality: 'high' });
	expect(film.status).toBe(200);
	const stopped = page.evaluate(async (b64) => {
		const send = () => {
			const f = new FormData();
			f.append('file', new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]), 'a.mp4');
			f.append('options', '{"to":"webm","quality":"high"}');
			return fetch('/api/convert/media-convert', { method: 'POST', body: f }).then((r) => r.status);
		};
		const all = [send(), send(), send()];
		setTimeout(() => fetch('/api/cancel', { method: 'POST' }), 400);
		return Promise.all(all);
	}, film.bytes.toString('base64'));
	expect((await stopped).at(-1)).toBe(499);
	expect((await convert(page, 'media-convert', 'voice.ogg', { to: 'wav' })).status).toBe(200);
});
