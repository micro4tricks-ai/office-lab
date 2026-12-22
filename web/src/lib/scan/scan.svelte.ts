import type { IconName } from '../components/Ui.svelte';
import { scanner, type Scanner } from './client';
import type { Filter } from './enhance';
import type { Quad } from './geometry';
import { note } from './facts';
import type { Made } from './scan.worker';
import { units, type Unit } from './unfinished';
import { allPages, blob, erase, eraseAll, imageKey, photoKey, thumbKey, write, type Mode, type ScanPage } from './store';

export const MODES: { id: Mode; icon: IconName; filter: Filter }[] = [
	{ id: 'document', icon: 'file-text', filter: 'color' },
	{ id: 'card', icon: 'identification-card', filter: 'color' },
	{ id: 'book', icon: 'book-open', filter: 'color' },
	{ id: 'receipt', icon: 'receipt', filter: 'gray' },
	{ id: 'board', icon: 'chalkboard-simple', filter: 'board' }
];

export { units } from './unfinished';

/** The scan on the table: its pages (saved as they are taken) and their small pictures. */
export function createScan() {
	const s = $state<{ ready: boolean; pages: ScanPage[]; thumbs: Record<string, string>; busy: number }>({ ready: false, pages: [], thumbs: {}, busy: 0 });
	let engine: Scanner | undefined;
	const lab = () => (engine ??= scanner());
	const plain = <T>(x: T) => $state.snapshot(x) as T;
	const uid = () => crypto.randomUUID();

	const show = (id: string, thumb: Blob) => {
		if (s.thumbs[id]) URL.revokeObjectURL(s.thumbs[id]);
		s.thumbs[id] = URL.createObjectURL(thumb);
	};
	async function working<T>(fn: () => Promise<T>): Promise<T> {
		s.busy++;
		try {
			return await fn();
		} finally {
			s.busy--;
		}
	}
	/** The look the person chose for all pages, if any: new pages follow it. */
	let lookAll: Filter | null = null;
	const at = (id: string) => s.pages.findIndex((p) => p.id === id);
	const renumber = () => s.pages.forEach((p, i) => (p.pos = i));

	/** Cuts, flattens and enhances one page from its photo, and saves the result. */
	async function make(id: string, straighten = false) {
		const p = s.pages[at(id)];
		if (!p) return;
		const photo = await blob(photoKey(p.photo));
		if (!photo) throw new Error('the photo is gone');
		const { quad, turns, tilt, filter, half } = plain(p);
		await keepMade(id, await lab().make({ key: p.photo, photo, look: { quad, turns, tilt, filter }, half, straighten }));
	}
	/** Shows a made page and writes it to the device. */
	async function keepMade(id: string, made: Made, photo?: Blob) {
		const i = at(id);
		if (i < 0) return; // deleted meanwhile
		Object.assign(s.pages[i], { width: made.width, height: made.height, tilt: made.tilt });
		show(id, made.thumb);
		const p = plain(s.pages[i]);
		await write([p], { [imageKey(id)]: made.image, [thumbKey(id)]: made.thumb, ...(photo && { [photoKey(p.photo)]: photo }) });
	}

	return {
		state: s,
		lab,
		/** Reads what was left from last time; pages the app had no time to finish are made now. */
		async load() {
			try {
				s.pages = await allPages();
				for (const p of s.pages) {
					const thumb = await blob(thumbKey(p.id));
					if (thumb) show(p.id, thumb);
				}
			} catch (e) {
				console.warn('[office-lab] scan: nothing to resume', e);
			}
			s.ready = true;
			for (const p of [...s.pages]) if (!s.thumbs[p.id]) await working(() => make(p.id)).catch((e) => console.error('[office-lab] scan:', e));
		},

		/** A new photo (or a frame of the live picture). `hint`: the edges the live camera saw, in fractions of the same picture. */
		add: (photo: Blob | ImageBitmap, name: string, mode: Mode, opt: { hint?: Quad; filter?: Filter; rightFirst?: boolean; replace?: string } = {}) =>
			working(async () => {
				const key = uid();
				const old = opt.replace ? s.pages[at(opt.replace)] : undefined;
				// Retake: both pages of a book's photo follow it, with the look they had.
				const both = old ? s.pages.filter((p) => p.photo === old.photo) : [];
				const halves: ScanPage['half'][] = old ? both.map((p) => p.half) : mode !== 'book' ? [undefined] : opt.rightFirst ? ['right', 'left'] : ['left', 'right'];
				const filter = old?.filter ?? lookAll ?? opt.filter ?? MODES.find((m) => m.id === mode)!.filter;
				const shot = await lab().shoot({ key, photo, name, hint: opt.hint && plain(opt.hint), filter, halves });
				note({ photo: `${shot.width}×${shot.height}`, ...shot.took });
				const common = { photo: key, photoW: shot.width, photoH: shot.height, quad: shot.quad, sure: shot.sure, turns: 0, tilt: 0, filter, at: Date.now() };
				if (old) {
					const before = old.photo;
					for (const p of both) Object.assign(s.pages[at(p.id)] ?? {}, common);
					for (const [i, p] of both.entries()) await keepMade(p.id, shot.made[i], shot.photo);
					await erase([], [photoKey(before)]);
					return { sure: shot.sure, ids: both.map((p) => p.id) };
				}
				let card: string | undefined;
				if (mode === 'card') {
					const last = s.pages.findLast((p) => p.card);
					card = last && s.pages.filter((p) => p.card === last.card).length === 1 ? last.card : uid();
				}
				const list = halves.map((half, i): ScanPage => ({ ...common, id: uid(), pos: s.pages.length + i, mode, half, card, width: 0, height: 0 }));
				s.pages.push(...list);
				for (const [i, p] of list.entries()) await keepMade(p.id, shot.made[i], shot.photo);
				return { sure: shot.sure, ids: list.map((p) => p.id) };
			}),

		/** Changes how a page is cut or looks, and makes it again. */
		change: (id: string, look: Partial<Pick<ScanPage, 'quad' | 'turns' | 'tilt' | 'filter'>>, straighten = false) =>
			working(async () => {
				const p = s.pages[at(id)];
				// Corners belong to the photo: the facing page of a book gets them too.
				const all = look.quad ? s.pages.filter((x) => x.photo === p.photo) : [p];
				for (const x of all) Object.assign(x, look, look.quad ? { sure: true } : {});
				for (const x of all) await make(x.id, straighten);
			}),
		/** One page as it would be with another look: a small picture for the review's choices, not kept. */
		async lookSample(id: string, filter: Filter): Promise<Blob | undefined> {
			const p = s.pages[at(id)];
			const photo = p && (await blob(photoKey(p.photo)));
			if (!p || !photo) return;
			const { quad, turns, tilt, half } = plain(p);
			return (await lab().make({ key: p.photo, photo, look: { quad, turns, tilt, filter }, half })).thumb;
		},
		lookForAll: (filter: Filter, progress: (done: number) => void) =>
			working(async () => {
				lookAll = filter; // pages added later take it too
				let n = 0;
				for (const p of [...s.pages]) {
					const i = at(p.id);
					if (i >= 0 && s.pages[i].filter !== filter) {
						s.pages[i].filter = filter;
						await make(p.id);
					}
					progress(++n);
				}
			}),

		/** Shows a new order while dragging; `keepOrder` saves it. */
		move(from: number, to: number) {
			if (from === to || from < 0 || to < 0 || to >= s.pages.length) return;
			s.pages.splice(to, 0, ...s.pages.splice(from, 1));
			renumber();
		},
		keepOrder: () => write(plain(s.pages)),

		async remove(id: string) {
			const p = s.pages[at(id)];
			if (!p) return;
			const gone = [imageKey(id), thumbKey(id)];
			if (!s.pages.some((x) => x.id !== id && x.photo === p.photo)) gone.push(photoKey(p.photo));
			// Off the device first: a page that left the screen must not come back next time.
			await erase([id], gone);
			s.pages = s.pages.filter((x) => x.id !== id);
			renumber();
			await write(plain(s.pages));
			if (s.thumbs[id]) URL.revokeObjectURL(s.thumbs[id]);
			delete s.thumbs[id];
		},
		async clear() {
			lookAll = null;
			await eraseAll();
			for (const u of Object.values(s.thumbs)) URL.revokeObjectURL(u);
			s.pages = [];
			s.thumbs = {};
		},

		photo: (p: ScanPage) => blob(photoKey(p.photo)),
		image: (p: ScanPage) => blob(imageKey(p.id)),
		/** The finished pages in order, the sides of a card already on one sheet. */
		async output(list = units(s.pages)): Promise<Blob[]> {
			const out: Blob[] = [];
			for (const u of list) {
				const images = (await Promise.all(u.pages.map((p) => blob(imageKey(p.id))))).filter((b) => !!b);
				if (!images.length) throw new Error('a page is not ready');
				out.push(u.pages[0].card ? (await lab().card(images)).image : images[0]);
			}
			return out;
		},

		close() {
			engine?.close();
			engine = undefined;
			for (const u of Object.values(s.thumbs)) URL.revokeObjectURL(u);
		}
	};
}
export type Scan = ReturnType<typeof createScan>;
