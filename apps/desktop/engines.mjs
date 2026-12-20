/**
 * The tools that need an engine pack: the same commands as the server version (server/app/tools),
 * run on this computer. Programs get their arguments as a list, never through a shell; files have
 * fixed names in a folder of their own that is deleted afterwards.
 */
import { app } from 'electron';
import { existsSync, readdirSync } from 'node:fs';
import { copyFile, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ToolError } from './error.mjs';
import { ANY_OFFICE, office } from './office.mjs';
import { locate } from './packs.mjs';
import { run } from './run.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPTS = app.isPackaged ? join(process.resourcesPath, 'scripts') : resolve(here, '../../server/app/scripts');
const PREFIX = 'office-lab-job-';
const pick = (value, allowed) => (allowed.includes(value) ? value : allowed[0]);
const between = (v, lo, hi, or) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : or);

/** Folders a crash left behind: nobody's files stay in the temporary folder. */
export async function sweep() {
	for (const n of readdirSync(tmpdir())) if (n.startsWith(PREFIX)) await rm(join(tmpdir(), n), { recursive: true, force: true }).catch(() => {});
}

const made = async (path) => existsSync(path) && (await stat(path)).size > 0;
async function need(id) {
	const p = await locate(id);
	if (!p) throw new ToolError('engine', id);
	return { ...p.exe, env: p.env };
}

// ---- PDF: Ghostscript and qpdf

/** Says early that a PDF needs a password. */
async function openable(job, { qpdf, env }) {
	const [code] = await run(job, qpdf, ['--requires-password', job.src], env, 30);
	if (code === 0) throw new ToolError('password');
	if (code !== 2 && code !== 3) throw new ToolError('corrupted'); // 2 = not encrypted, 3 = opens without a password
}
function shrink(src, out, preset, dpi) {
	const args = ['-q', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-sDEVICE=pdfwrite', '-dCompatibilityLevel=1.5', `-dPDFSETTINGS=/${preset}`, '-dDetectDuplicateImages=true', '-dCompressFonts=true'];
	if (dpi)
		args.push(
			...['Color', 'Gray', 'Mono'].map((k) => `-dDownsample${k}Images=true`),
			`-dColorImageResolution=${dpi}`,
			`-dGrayImageResolution=${dpi}`,
			`-dMonoImageResolution=${dpi * 2}`,
			'-dColorImageDownsampleThreshold=1.0',
			'-dGrayImageDownsampleThreshold=1.0'
		);
	return [...args, `-sOutputFile=${out}`, src];
}
async function squeeze(job, x, preset, dpi, out) {
	const [code] = await run(job, x.gs, shrink(job.src, out, preset, dpi), x.env);
	if (code !== 0 || !(await made(out))) throw new ToolError('corrupted');
	return (await stat(out)).size;
}
/** Picture resolutions tried for a target size, best first. */
const DPIS = [200, 150, 120, 96, 72, 50, 36];
async function compress(job) {
	const x = await need('pdf');
	await openable(job, x);
	const out = job.out('pdf');
	const o = job.options;
	if (o.mode === 'target') {
		const target = between(o.target_mb, 0.05, 500, 2) * 1024 * 1024;
		const trial = (dpi) => join(job.dir, `try-${dpi}.pdf`);
		let [lo, hi, best] = [0, DPIS.length - 1, 0];
		while (lo <= hi) {
			const mid = (lo + hi) >> 1;
			const dpi = DPIS[mid];
			if ((await squeeze(job, x, dpi <= 72 ? 'screen' : 'ebook', dpi, trial(dpi))) <= target) {
				best = dpi;
				hi = mid - 1;
			} else lo = mid + 1;
		}
		if (!best) {
			best = DPIS.at(-1);
			if (!existsSync(trial(best))) await squeeze(job, x, 'screen', best, trial(best));
			job.note = 'target-missed';
		}
		await rename(trial(best), out);
	} else await squeeze(job, x, pick(o.level, ['ebook', 'screen', 'printer']), 0, out);
	if ((await stat(out)).size >= (await stat(job.src)).size) {
		await copyFile(job.src, out); // never hand back a bigger file
		job.note = 'kept-original';
	}
	return out;
}
async function repair(job) {
	const x = await need('pdf');
	const out = job.out('pdf');
	const [code, said] = await run(job, x.qpdf, ['--object-streams=generate', job.src, out], x.env);
	if (/password/i.test(said)) throw new ToolError('password');
	if ((code === 0 || code === 3) && (await made(out))) return out; // 3 = mended, with warnings
	await rm(out, { force: true });
	// qpdf gave up: let Ghostscript rebuild the file from what it can read.
	await squeeze(job, x, 'default', 0, out);
	return out;
}
/** What turns Ghostscript's output into PDF/A: the colour profile goes into the file. */
const PDFA = `%!
[/_objdef {icc} /type /stream /OBJ pdfmark
[{icc} << /N 3 >> /PUT pdfmark
[{icc} (srgb.icc) (r) file /PUT pdfmark
[/_objdef {intent} /type /dict /OBJ pdfmark
[{intent} << /Type /OutputIntent /S /GTS_PDFA1 /DestOutputProfile {icc} /OutputConditionIdentifier (sRGB) >> /PUT pdfmark
[{Catalog} << /OutputIntents [{intent}] >> /PUT pdfmark
`;
async function pdfa(job) {
	const x = await need('pdf');
	await openable(job, x);
	const level = pick(job.options.level, ['PDF/A-2b', 'PDF/A-1b', 'PDF/A-3b']);
	const out = job.out('pdf');
	await writeFile(join(job.dir, 'srgb.icc'), await readFile(join(here, 'srgb.icc')));
	await writeFile(join(job.dir, 'def.ps'), PDFA);
	const args = ['-q', '-dSAFER', '--permit-file-read=srgb.icc', `-dPDFA=${level[6]}`, '-dBATCH', '-dNOPAUSE', '-dPDFACompatibilityPolicy=1', '-sColorConversionStrategy=RGB', '-sDEVICE=pdfwrite', `-sOutputFile=${out}`, 'def.ps', job.src];
	const [code, said] = await run(job, x.gs, args, x.env);
	if (code !== 0 || !(await made(out))) throw new ToolError('corrupted', said.slice(-300));
	// It gives up on PDF/A quietly where a file cannot be one: check that the file says what it is.
	if (!(await readFile(out)).includes('pdfaid:part')) throw new ToolError('corrupted', 'not PDF/A');
	return out;
}

// ---- PDF to Word and Excel: our two Python scripts

const script = (name, ext) => async (job) => {
	const { python } = await need('word');
	const out = job.out(ext);
	// -I: nothing from the environment or the current folder; the scripts' own folder is added here.
	const start = 'import sys, runpy; sys.path.insert(0, sys.argv[1]); sys.argv = sys.argv[2:]; runpy.run_path(sys.argv[0], run_name="__main__")';
	const [code, said] = await run(job, python, ['-I', '-X', 'utf8', '-c', start, SCRIPTS, join(SCRIPTS, name), job.src, out]);
	if (code === 3 && ext === 'xlsx') throw new ToolError('nothing', 'no table found');
	if (/password|encrypted/i.test(said)) throw new ToolError('password');
	if (code !== 0 || !(await made(out))) throw new ToolError('corrupted', said.slice(-300));
	return out;
};

// ---- calibre and pandoc

const ebook = (fixed) => async (job) => {
	const x = await need('books');
	const to = fixed ?? pick(job.options.to, ['epub', 'azw3', 'mobi', 'fb2', 'docx', 'pdf', 'txt']);
	if (to === job.ext) throw new ToolError('bad-options', 'same format');
	const out = job.out(to);
	const args = [job.src, out];
	if (to === 'pdf') args.push('--paper-size', 'a4', '--pdf-page-numbers');
	// calibre's guessing of headers and footers fails on short PDFs.
	if (job.ext === 'pdf') args.push('--pdf-header-skip', '0', '--pdf-footer-skip', '0');
	// Its settings stay with the job: a calibre the person uses is not touched.
	const [code, said] = await run(job, x.ebook, args, { ...x.env, CALIBRE_CONFIG_DIRECTORY: join(job.dir, 'calibre'), CALIBRE_TEMP_DIR: job.dir });
	if (/drmerror/i.test(said)) throw new ToolError('drm');
	if (code !== 0 || !(await made(out))) throw new ToolError('corrupted', said.slice(-300));
	return out;
};

const READERS = { md: 'markdown', markdown: 'markdown', txt: 'markdown', docx: 'docx', odt: 'odt', epub: 'epub', html: 'html', htm: 'html', tex: 'latex', rst: 'rst', org: 'org' };
const WRITERS = { docx: 'docx', odt: 'odt', md: 'gfm', html: 'html', epub: 'epub3', tex: 'latex', rst: 'rst' };
async function looksArabic(path) {
	const text = (await readFile(path)).subarray(0, 20_000).toString('utf8').replace(/<[^>]+>|\\[a-zA-Z]+/g, '');
	const count = (re) => (text.match(re) ?? []).length;
	return count(/[\u0600-\u06ff]/g) > count(/[A-Za-z]/g);
}
const pandoc = (fixed) => async (job) => {
	const x = await need('docs');
	const to = fixed ?? pick(job.options.to, Object.keys(WRITERS));
	const from = READERS[job.ext];
	if (WRITERS[to] === from || (to === 'md' && from === 'markdown')) throw new ToolError('bad-options', 'same format');
	const out = job.out(to);
	// --sandbox: the file cannot make pandoc read other files or fetch addresses.
	const args = ['--sandbox', '-f', from, '-t', WRITERS[to], '-o', out];
	if (['html', 'epub', 'tex', 'odt', 'docx'].includes(to)) args.push('--standalone');
	if (to === 'html') args.push('--embed-resources');
	if (!['docx', 'odt', 'epub'].includes(job.ext) && (await looksArabic(job.src))) args.push('-M', 'dir=rtl', '-M', 'lang=ar');
	if (to === 'html' || to === 'epub') args.push('-M', `title=${job.title}`);
	const [code, said] = await run(job, x.pandoc, [...args, job.src], x.env);
	if (code !== 0 || !(await made(out))) throw new ToolError('corrupted', said.slice(-300));
	return out;
};

// ---- FFmpeg

const VIDEO = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi', 'wmv', 'asf', 'flv', '3gp', '3g2', 'mpg', 'mpeg', 'ts', 'mts', 'm2ts', 'vob', 'ogv'];
const AUDIO = ['mp3', 'wav', 'ogg', 'oga', 'opus', 'm4a', 'aac', 'flac', 'amr', 'wma', 'aif', 'aiff', 'ac3', 'caf', 'mka'];
/** Real media containers only: a playlist could make FFmpeg read other files or fetch addresses. */
const DEMUXERS = 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,asf,flv,mpeg,mpegts,mpegvideo,ogg,mp3,wav,aac,flac,amr,amrnb,amrwb,aiff,ac3,caf,h264,hevc,m4v,dv,vob';
const CRF = { mp4: { high: 20, medium: 24, low: 28, 'very-low': 32 }, webm: { high: 30, medium: 35, low: 40, 'very-low': 45 } };
/** Limits the short side (a phone's upright video shrinks like a wide one), even sizes. */
function scale(height) {
	if (!height) return 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
	return `scale='if(gt(iw\\,ih)\\,-2\\,trunc(min(iw\\,${height})/2)*2)':'if(gt(iw\\,ih)\\,trunc(min(ih\\,${height})/2)*2\\,-2)'`;
}
async function media(job) {
	const x = await need('media');
	const o = job.options;
	const to = pick(o.to, ['mp4', 'webm', 'mp3', 'm4a', 'wav', 'ogg']);
	const film = to === 'mp4' || to === 'webm';
	if (film && !VIDEO.includes(job.ext)) throw new ToolError('bad-options', 'audio file to a video format');
	const out = job.out(to);
	const quality = pick(o.quality, ['medium', 'high', 'low', 'very-low']);
	const kbps = `${pick(String(o.kbps), ['128', '64', '96', '192', '320'])}k`;
	const picture = ['-map', '0:v:0', '-map', '0:a:0?', '-vf', scale(Math.round(between(o.height, 0, 2160, 0)))];
	const how = {
		mp4: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(CRF.mp4[quality]), '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart'],
		webm: ['-c:v', 'libvpx-vp9', '-crf', String(CRF.webm[quality]), '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', '-c:a', 'libopus', '-b:a', '96k'],
		mp3: ['-c:a', 'libmp3lame', '-b:a', kbps],
		m4a: ['-c:a', 'aac', '-b:a', kbps, '-movflags', '+faststart'],
		wav: ['-c:a', 'pcm_s16le'],
		ogg: ['-c:a', 'libopus', '-b:a', kbps]
	}[to];
	const args = ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-format_whitelist', DEMUXERS, '-protocol_whitelist', 'file', '-i', `file:in.${job.ext}`];
	args.push(...(film ? picture : ['-map', '0:a:0', '-vn']), ...how, ...(o.mute === true && film ? ['-an'] : []), '-map_metadata', '-1', `file:out.${to}`);
	const [code, said] = await run(job, x.ffmpeg, args, x.env);
	if (code !== 0 || !(await made(out))) throw new ToolError(/matches no streams|does not contain any stream/.test(said) ? 'nothing' : 'corrupted', said.slice(-300));
	return out;
}

const withOffice = async (job) => office(job, await need('office'), made);
const tool = (pack, from, work, seconds = 120) => ({ pack, from, work, seconds });
export const ENGINE_TOOLS = {
	'word-to-pdf': tool('office', ['doc', 'docx', 'odt', 'rtf'], withOffice, 300),
	'excel-to-pdf': tool('office', ['xls', 'xlsx', 'ods'], withOffice, 300),
	'powerpoint-to-pdf': tool('office', ['ppt', 'pptx', 'pps', 'ppsx', 'odp'], withOffice, 300),
	'convert-to-pdf': tool('office', ANY_OFFICE, withOffice, 300),
	'pdf-to-pdfa': tool('pdf', ['pdf'], pdfa, 300),
	'compress-pdf-strong': tool('pdf', ['pdf'], compress, 300),
	'repair-pdf': tool('pdf', ['pdf'], repair, 300),
	'pdf-to-word': tool('word', ['pdf'], script('pdf_to_docx.py', 'docx'), 600),
	'pdf-to-excel': tool('word', ['pdf'], script('pdf_to_xlsx.py', 'xlsx'), 600),
	'ebook-convert': tool('books', ['epub', 'mobi', 'azw', 'azw3', 'fb2', 'docx', 'odt', 'rtf', 'txt', 'pdf'], ebook(), 600),
	'epub-to-pdf': tool('books', ['epub'], ebook('pdf'), 600),
	'pdf-to-epub': tool('books', ['pdf'], ebook('epub'), 600),
	'mobi-to-epub': tool('books', ['mobi', 'azw', 'azw3'], ebook('epub'), 600),
	'document-convert': tool('docs', Object.keys(READERS), pandoc()),
	'latex-to-word': tool('docs', ['tex'], pandoc('docx')),
	'word-to-latex': tool('docs', ['docx', 'odt'], pandoc('tex')),
	'media-convert': tool('media', [...VIDEO, ...AUDIO], media, 3600)
};
const TYPES = {
	pdf: 'application/pdf',
	epub: 'application/epub+zip',
	mobi: 'application/x-mobipocket-ebook',
	azw3: 'application/vnd.amazon.mobi8-ebook',
	fb2: 'application/x-fictionbook+xml',
	docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
	xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
	odt: 'application/vnd.oasis.opendocument.text',
	txt: 'text/plain',
	md: 'text/markdown',
	html: 'text/html',
	tex: 'application/x-tex',
	rst: 'text/x-rst',
	mp4: 'video/mp4',
	webm: 'video/webm',
	mp3: 'audio/mpeg',
	m4a: 'audio/mp4',
	wav: 'audio/wav',
	ogg: 'audio/ogg'
};

/** One file through one tool. → { bytes, ext, type, note } */
export async function convert(id, file, options, stop) {
	const t = ENGINE_TOOLS[id];
	const ext = /\.([a-z0-9]{1,8})$/i.exec(file?.name ?? '')?.[1].toLowerCase() ?? '';
	if (!file || !t.from.includes(ext)) throw new ToolError('wrong-type');
	await need(t.pack);
	const dir = await mkdtemp(join(tmpdir(), PREFIX));
	try {
		const job = { dir, src: join(dir, `in.${ext}`), out: (e) => join(dir, `out.${e}`), ext, options, seconds: t.seconds, title: file.name.replace(/\.[^.]+$/, ''), stop };
		await writeFile(job.src, Buffer.from(await file.arrayBuffer()));
		const out = await t.work(job);
		const to = out.split('.').pop();
		return { bytes: await readFile(out), ext: to, type: TYPES[to] ?? 'application/octet-stream', note: job.note };
	} finally {
		// A program that was just stopped may hold its files for a moment.
		rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }).catch(() => {});
	}
}
