/**
 * The AI models three tools need (translation, background removal, enlarging). They are too large
 * for the installer: the person downloads one from inside the app, once. Fixed revisions and
 * SHA-256 are in models.json; a file is kept only when its checksum is right. main.mjs serves the
 * folder to the page as /models/.
 */
import { net } from 'electron';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, readFileSync, statSync } from 'node:fs';
import { copyFile, mkdir, rename, rm, statfs } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODELS = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'models.json'), 'utf8'));
let root = '';
/** id → { state: 'downloading' | 'failed', done, error, stop } */
const busy = new Map();

export const startModels = (dir) => (root = dir);
const at = (f) => join(root, ...f.path.split('/'));
const sizeOf = (id) => MODELS[id].reduce((n, f) => n + f.size, 0);
const here = (id) => MODELS[id].every((f) => existsSync(at(f)) && statSync(at(f)).size === f.size);

export function listModels() {
	return Object.keys(MODELS).map((id) => {
		const now = busy.get(id);
		return { id, size: sizeOf(id), state: now ? now.state : here(id) ? 'ready' : 'none', done: now?.done ?? 0, error: now?.error };
	});
}

const hashOf = (path) =>
	new Promise((done, fail) => {
		const h = createHash('sha256');
		createReadStream(path).on('data', (d) => h.update(d)).on('end', () => done(h.digest('hex'))).on('error', fail);
	});

/** One file into its place; a broken-off download goes on from where it stopped. */
async function fetchFile(f, job) {
	const to = at(f);
	const before = job.done;
	if (existsSync(to) && statSync(to).size === f.size && (await hashOf(to)) === f.sha256) return void (job.done = before + f.size);
	await mkdir(dirname(to), { recursive: true });
	const part = `${to}.part`;
	// For tests: the same files from a folder (their checksums are checked all the same).
	const cache = process.env.OFFICE_LAB_MODEL_FILES;
	if (cache && existsSync(join(cache, f.path))) await copyFile(join(cache, f.path), part);
	for (let tries = 0; ; tries++) {
		const have = existsSync(part) ? statSync(part).size : 0;
		job.done = before + have;
		if (have >= f.size) break;
		try {
			const res = await net.fetch(f.url, { signal: job.stop.signal, credentials: 'omit', headers: { 'user-agent': 'Rozma', ...(have ? { range: `bytes=${have}-` } : {}) } });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const go = res.status === 206;
			if (!go) job.done = before;
			const out = createWriteStream(part, { flags: go ? 'a' : 'w' });
			try {
				for await (const piece of res.body) {
					if (!out.write(piece)) await new Promise((r) => out.once('drain', r));
					job.done += piece.length;
				}
			} finally {
				await new Promise((r) => out.end(r));
			}
			break;
		} catch (e) {
			if (job.stop.signal.aborted || tries === 4) throw Object.assign(new Error(e.message), { why: 'network' });
			await new Promise((r) => setTimeout(r, 1500 * (tries + 1)));
		}
	}
	if ((await hashOf(part)) !== f.sha256) {
		await rm(part, { force: true });
		throw Object.assign(new Error(`${f.path}: wrong checksum`), { why: 'checksum' });
	}
	await rm(to, { force: true });
	await rename(part, to);
	job.done = before + f.size;
}

/** Starts the download; `listModels` tells how it goes. */
export function getModel(id) {
	if (!Object.hasOwn(MODELS, id)) return false;
	if (busy.has(id) && busy.get(id).state !== 'failed') return true;
	const job = { state: 'downloading', done: 0, stop: new AbortController() };
	busy.set(id, job);
	(async () => {
		await mkdir(root, { recursive: true });
		const disk = await statfs(root);
		if (disk.bavail * disk.bsize < sizeOf(id) + 200e6) throw Object.assign(new Error('disk full'), { why: 'space' });
		for (const f of MODELS[id]) await fetchFile(f, job);
		busy.delete(id);
	})().catch((e) => {
		if (job.stop.signal.aborted) return busy.delete(id);
		console.error(`[office-lab] model ${id}:`, e.message);
		Object.assign(job, { state: 'failed', error: e.why ?? (e.code === 'ENOSPC' ? 'space' : 'network') });
	});
	return true;
}

/** Stops a download, or deletes the model's files. */
export async function dropModel(id) {
	if (!Object.hasOwn(MODELS, id)) return false;
	busy.get(id)?.stop.abort();
	busy.delete(id);
	for (const f of MODELS[id]) {
		await rm(at(f), { force: true }).catch(() => {});
		await rm(`${at(f)}.part`, { force: true }).catch(() => {});
	}
	return true;
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** → a Response, or null when the address is not one of these. */
export async function answerModels(req, path) {
	const [what, id, more] = path.split('/');
	if (what !== 'ai-models' || more !== undefined) return null;
	if (!id) return req.method === 'GET' ? json(listModels()) : json({}, 404);
	const ok = req.method === 'POST' ? getModel(id) : req.method === 'DELETE' ? await dropModel(id) : false;
	return json({ ok }, ok ? 200 : 404);
}
