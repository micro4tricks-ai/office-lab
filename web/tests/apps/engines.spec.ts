import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { expect, test, type Page } from '@playwright/test';
import { strToU8, unzipSync, zipSync } from 'fflate';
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

async function convert(page: Page, tool: string, file: string | { name: string; text: string | Uint8Array }, options: object = {}) {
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
	if (r.status !== 200) console.log(`   ${bytes.toString().slice(0, 900)}`);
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
	// A page turned for the reader (page 2 of this file) used to lose all its text, with no word about it.
	const turned = { name: 'turned.pdf', text: readFileSync(fileURLToPath(new URL('../fixtures/pdf/text3.pdf', import.meta.url))) };
	const words = zipText((await convert(page, 'pdf-to-word', turned)).bytes, /word\/document\.xml/).replace(/<[^>]+>/g, ' ');
	for (const w of ['fox', 'Invoice', '1500', 'Cairo']) expect(words).toContain(w);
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
	// The file can be given while the program is still on its way; only the run waits for it.
	await page.getByTestId('file-input').setInputFiles([fx('notes.md')]);
	await expect(page.getByTestId('run')).toBeDisabled();
	await page.getByRole('button', { name: /^Download \([34]\d(\.\d)? MB\)/ }).click();
	await expect(page.getByTestId('run')).toBeEnabled({ timeout: 180_000 });
	await expect(page.getByTestId('pack')).toHaveCount(0);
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

test('a hostile document cannot call out or pull in files of this computer', async ({ page }) => {
	const { createServer } = await import('node:http');
	const { mkdtempSync } = await import('node:fs');
	const { tmpdir } = await import('node:os');
	const { join } = await import('node:path');
	const { pathToFileURL } = await import('node:url');
	const asked: string[] = [];
	const server = createServer((req, res) => (asked.push(req.url ?? ''), res.end('x')));
	await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
	const web = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
	// A secret picture and a secret text outside the job's folder. The picture: 41 x 43 pixels, to be told apart.
	const dir = mkdtempSync(join(tmpdir(), 'secret-'));
	const png = Buffer.from(await page.evaluate(async () => {
		const c = new OffscreenCanvas(41, 43);
		const x = c.getContext('2d')!;
		x.fillStyle = '#f0f';
		x.fillRect(0, 0, 41, 43);
		return [...new Uint8Array(await (await c.convertToBlob()).arrayBuffer())];
	}));
	writeFileSync(join(dir, 'secret.png'), png);
	writeFileSync(join(dir, 'secret.txt'), 'TOPSECRET');
	const pic = pathToFileURL(join(dir, 'secret.png')).href;
	const txt = pathToFileURL(join(dir, 'secret.txt')).href;
	const clean = (what: string, bytes: Buffer, status: number) => {
		if (status !== 200) return;
		const all = bytes.subarray(0, 2).toString() === 'PK' ? Buffer.concat(Object.values(unzipSync(bytes)).map((b) => Buffer.from(b))) : bytes;
		expect.soft(all.includes(png) || all.includes('TOPSECRET') || /\/Width 41\b/.test(all.toString('latin1')), `${what}: holds the secret`).toBe(false);
	};
	const zip = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));

	if (has('office')) {
		const pict = (id: string) =>
			`<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="900000" cy="900000"/><wp:docPr id="1" name="p"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="p"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:link="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="900000" cy="900000"/></a:xfrm><a:prstGeom prst="rect"/></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
		const rel = (id: string, type: string, to: string) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${to}" TargetMode="External"/>`;
		const rels = (body: string) => `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${body}</Relationships>`;
		const docx = zip({
			'[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>',
			'_rels/.rels': rels('<Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'),
			'word/document.xml': `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p><w:r><w:t>hello</w:t></w:r></w:p>${pict('p1')}${pict('p2')}<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>INCLUDETEXT "${join(dir, 'secret.txt').replace(/\\/g, '\\\\')}"</w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:body></w:document>`,
			'word/settings.xml': '<?xml version="1.0"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:attachedTemplate r:id="t1"/></w:settings>',
			'word/_rels/document.xml.rels': rels(rel('p1', 'image', `${web}/office-picture.png`) + rel('p2', 'image', pic) + '<Relationship Id="s1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>'),
			'word/_rels/settings.xml.rels': rels(rel('t1', 'attachedTemplate', `${web}/office-template.dotx`))
		});
		for (const landscape of [false, true]) {
			const r = await convert(page, 'convert-to-pdf', { name: 'a.docx', text: docx }, { landscape });
			clean(`docx ${landscape}`, r.bytes, r.status);
		}
		const frame = (href: string, n: number) => `<text:p><draw:frame draw:name="f${n}" text:anchor-type="paragraph" svg:width="3cm" svg:height="3cm"><draw:image xlink:href="${href}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame></text:p>`;
		const odt = zip({
			mimetype: 'application/vnd.oasis.opendocument.text',
			'META-INF/manifest.xml': '<?xml version="1.0"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>',
			'content.xml': `<?xml version="1.0"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2"><office:body><office:text><text:p>hello</text:p>${frame(`${web}/odt.png`, 1)}${frame(pic, 2)}<text:section text:name="S"><text:section-source xlink:href="${txt}" xlink:type="simple"/><text:p>was</text:p></text:section></office:text></office:body></office:document-content>`
		});
		for (const landscape of [false, true]) {
			const r = await convert(page, 'word-to-pdf', { name: 'a.odt', text: odt }, { landscape });
			keep(`hostile-${landscape}.pdf`, r.bytes);
			clean(`odt ${landscape}`, r.bytes, r.status);
		}
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="300" height="300"><rect width="9" height="9"/><image xlink:href="${web}/office-svg.png" width="90" height="90"/><image xlink:href="${pic}" x="100" width="90" height="90"/></svg>`;
		const r = await convert(page, 'convert-to-pdf', { name: 'a.svg', text: svg });
		clean('svg', r.bytes, r.status);
	}
	if (has('books')) {
		const body = `<h1>probe</h1><p>before</p><img src="${web}/book.png"/><img src="${pic}"/><iframe src="${txt}"></iframe><object data="${txt}"></object><p>after</p>`;
		const epub = zip({
			mimetype: 'application/epub+zip',
			'META-INF/container.xml': '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
			'c.opf': `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">x</dc:identifier><dc:title>t</dc:title><dc:language>en</dc:language></metadata><manifest><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/><item id="s" href="${pic}" media-type="image/png"/><item id="u" href="${txt}" media-type="text/plain"/></manifest><spine><itemref idref="c"/></spine></package>`,
			'c.xhtml': `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>c</title><link rel="stylesheet" href="${web}/book.css"/><style>@import url("${web}/book2.css"); body{background:url("${pic}")}</style></head><body>${body}</body></html>`
		});
		for (const to of ['pdf', 'docx', 'fb2', 'txt']) {
			const r = await convert(page, 'ebook-convert', { name: 'a.epub', text: epub }, { to });
			clean(`epub to ${to}`, r.bytes, r.status);
		}
		// calibre reads Markdown-like text: a picture may be written there too.
		const r = await convert(page, 'ebook-convert', { name: 'a.txt', text: `# hello\n\n![a](${pic})\n\n![b](${web}/text.png)\n\n${body}\n` }, { to: 'epub' });
		keep('hostile-txt.epub', r.bytes);
		clean('txt', r.bytes, r.status);
	}
	if (has('docs')) {
		const r = await convert(page, 'document-convert', { name: 'a.md', text: `![a](${pic})\n\n![b](${web}/pandoc.png)\n` }, { to: 'html' });
		clean('md', r.bytes, r.status);
	}
	server.close();
	expect(asked).toEqual([]);
});
