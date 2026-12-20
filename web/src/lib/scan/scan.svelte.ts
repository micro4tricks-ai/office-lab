import type { IconName } from '../components/Ui.svelte';
import { scanner, type Scanner } from './client';
import type { Filter } from './enhance';
import type { Quad } from './geometry';
import { allPages, blob, erase, eraseAll, imageKey, photoKey, thumbKey, write, type Mode, type ScanPage } from './store';

export const MODES: { id: Mode; icon: IconName; filter: Filter }[] = [
	{ id: 'document', icon: 'file-text', filter: 'color' },
	{ id: 'card', icon: 'identification-card', filter: 'color' },
	{ id: 'book', icon: 'book-open', filter: 'color' },
	{ id: 'receipt', icon: 'receipt', filter: 'gray' },
	{ id: 'board', icon: 'chalkboard-simple', filter: 'board' }
];

/** What leaves the scanner as one page: a page, or the two sides of a card on one sheet. */
export type Unit = { pages: ScanPage[]; fit: boolean };
export function units(pages: ScanPage[]): Unit[] {
	const out: Unit[] = [];
	const cards = new Map<string, Unit>();
	for (const p of pages) {
		const card = p.card && cards.get(p.card);
		if (card) {
			card.pages.push(p);
			continue;
		}
		const unit: Unit = { pages: [p], fit: p.mode === 'receipt' };
		if (p.card) cards.set(p.card, unit);
		out.push(unit);
	}
	return out;
}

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
	const at = (id: string) => s.pages.findIndex((p) => p.id === id);
	const renumber = () => s.pages.forEach((p, i) => (p.pos = i));

	/** Cuts, flattens and enhances one page from its photo, and saves the result. */
	async function make(id: string, straighten = false, photo?: Blob) {
		const p = s.pages[at(id)];
		if (!p) return;
		photo ??= await blob(photoKey(p.photo));
		if (!photo) throw new Error('the photo is gone');
		const { quad, turns, tilt, filter, half } = plain(p);
		const made = await lab().make({ photo, look: { quad, turns, tilt, filter }, half, straighten });
		const i = at(id);
		if (i < 0) return; // deleted meanwhile
		Object.assign(s.pages[i], { width: made.width, height: made.height, tilt: made.tilt });
		await write([plain(s.pages[i])], { [imageKey(id)]: made.image, [thumbKey(id)]: made.thumb });
		show(id, made.thumb);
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

		/** A new photo. `hint`: the edges the live camera saw, in fractions of the picture. */
		add: (photo: Blob, name: string, mode: Mode, opt: { hint?: Quad; filter?: Filter; rightFirst?: boolean; replace?: string } = {}) =>
			working(async () => {
				const taken = await lab().take(photo, name, opt.hint);
				const key = uid();
				const common = { photo: key, photoW: taken.width, photoH: taken.height, quad: taken.quad, sure: taken.sure, at: Date.now() };
				const old = opt.replace ? s.pages[at(opt.replace)] : undefined;
				if (old) {
					// Retake: both pages of a book's photo follow it.
					const before = old.photo;
					const both = s.pages.filter((p) => p.photo === before);
					for (const p of both) Object.assign(p, common, { turns: 0, tilt: 0, width: 0, height: 0 });
					await write(both.map(plain), { [photoKey(key)]: taken.photo });
					await erase([], [photoKey(before), ...both.flatMap((p) => [imageKey(p.id), thumbKey(p.id)])]);
					for (const p of both) await make(p.id, false, taken.photo);
					return { sure: taken.sure, ids: both.map((p) => p.id) };
				}
				const fresh = (more: Partial<ScanPage>): ScanPage => ({
					...common,
					id: uid(),
					pos: s.pages.length,
					turns: 0,
					tilt: 0,
					filter: opt.filter ?? MODES.find((m) => m.id === mode)!.filter,
					mode,
					width: 0,
					height: 0,
					...more
				});
				let list: ScanPage[];
				if (mode === 'book') {
					const order = opt.rightFirst ? (['right', 'left'] as const) : (['left', 'right'] as const);
					list = order.map((half, i) => fresh({ half, pos: s.pages.length + i }));
				} else if (mode === 'card') {
					const last = s.pages.findLast((p) => p.card);
					const open = last && s.pages.filter((p) => p.card === last.card).length === 1;
					list = [fresh({ card: open ? last.card : uid() })];
				} else list = [fresh({})];
				// The photo is safe on the disk before the slow part begins.
				await write(list, { [photoKey(key)]: taken.photo });
				s.pages.push(...list);
				for (const p of list) await make(p.id, false, taken.photo);
				return { sure: taken.sure, ids: list.map((p) => p.id) };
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
		lookForAll: (filter: Filter, progress: (done: number) => void) =>
			working(async () => {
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
			s.pages = s.pages.filter((x) => x.id !== id);
			renumber();
			const gone = [imageKey(id), thumbKey(id)];
			if (!s.pages.some((x) => x.photo === p.photo)) gone.push(photoKey(p.photo));
			await erase([id], gone);
			await write(plain(s.pages));
			if (s.thumbs[id]) URL.revokeObjectURL(s.thumbs[id]);
			delete s.thumbs[id];
		},
		async clear() {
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

/** How many pages an earlier visit left unfinished (for the card in "My files"). */
export async function unfinished(): Promise<{ pages: number; at: number; thumb?: Blob } | null> {
	try {
		// Asking must not create an empty store on a device that never scanned.
		const known = await indexedDB.databases?.();
		if (known && !known.some((d) => d.name === 'office-lab-scan')) return null;
		const list = await allPages();
		if (!list.length) return null;
		return { pages: units(list).length, at: Math.max(...list.map((p) => p.at)), thumb: await blob(thumbKey(list[0].id)) };
	} catch {
		return null;
	}
}
