/**
 * Lays Home's shelves in full rows (DESIGN.md §6): big groups keep their order, small ones fill the
 * gaps, every row ends flush. Also sizes the "most used" row and shows the "more types" arrow.
 */
const FILLERS = new Set(['pdf-safe', 'ocr', 'files', 'ebook', 'data-fmt']);

export type Shelf = { n: number; filler: boolean };
export type Place = { index: number; span: number };

/** Pure part (unit-tested): the order and width, in cells, of each shelf for a row of `cols`. */
export function arrange(shelves: Shelf[], cols: number): Place[] {
	const left = shelves.map((s, index) => ({ ...s, index }));
	const out: Place[] = [];
	while (left.length) {
		const row = [left.shift()!];
		let used = Math.min(row[0].n, cols);
		if (row[0].n <= cols) {
			while (left.length && !left[0].filler && used + left[0].n <= cols) {
				used += left[0].n;
				row.push(left.shift()!);
			}
			for (;;) {
				let best = -1;
				left.forEach((s, i) => {
					if (s.filler && used + s.n <= cols && (best < 0 || s.n > left[best].n)) best = i;
				});
				if (best < 0) break;
				used += left[best].n;
				row.push(left.splice(best, 1)[0]);
			}
		}
		let extra = cols - used;
		row.forEach((s, i) => {
			const add = Math.ceil(extra / (row.length - i));
			extra -= add;
			out.push({ index: s.index, span: Math.min(s.n, cols) + add });
		});
	}
	return out;
}

/**
 * How many cells fit. The biggest groups have 12 and 8 tools: a row that is almost wide enough
 * (a scrollbar took the last few pixels) takes slightly narrower cells, so no tool is left alone.
 */
export function columns(width: number, cell: number): number {
	const n = Math.max(2, Math.floor((width + 1) / cell));
	const next = n < 8 ? 8 : 12;
	return n < next && n >= next - 2 && width / next >= cell * 0.87 ? next : n;
}

/** Svelte attachment for Home's page element. */
export function packShelves(page: HTMLElement) {
	let frame = 0;
	function pack() {
		const wrap = page.querySelector<HTMLElement>('.shelves');
		const strip = page.querySelector<HTMLElement>('.tabs');
		strip?.parentElement!.classList.toggle('more', strip.scrollWidth > strip.clientWidth + 2);
		const probe = document.createElement('i');
		probe.style.cssText = 'position:absolute;width:var(--pitch)';
		page.append(probe);
		const cell = probe.getBoundingClientRect().width || 95;
		probe.remove();
		const feat = page.querySelector<HTMLElement>('.featgrid');
		if (feat) {
			const n = Math.max(2, Math.min(12, Math.floor(feat.clientWidth / cell + 0.15)));
			const rows = innerWidth < 600 && innerHeight > 500 ? 2 : 1;
			feat.style.setProperty('--fcols', String(Math.min(n, feat.children.length)));
			[...feat.children].forEach((c, i) => ((c as HTMLElement).hidden = i >= n * rows));
		}
		if (!wrap) return;
		const cols = columns(wrap.clientWidth, cell);
		wrap.style.setProperty('--cols', String(cols));
		const els = [...wrap.children] as HTMLElement[];
		arrange(els.map((el) => ({ n: Number(el.dataset.n), filler: FILLERS.has(el.dataset.g!) })), cols).forEach((p, order) => {
			const el = els[p.index];
			el.style.order = String(order);
			el.style.gridColumn = `span ${p.span}`;
			el.style.setProperty('--n', String(Math.min(Number(el.dataset.n), cols)));
		});
	}
	const soon = () => {
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(pack);
	};
	pack();
	const size = new ResizeObserver(soon);
	size.observe(page);
	const change = new MutationObserver(soon);
	change.observe(page, { childList: true, subtree: true });
	document.fonts?.ready.then(soon);
	return () => {
		size.disconnect();
		change.disconnect();
		cancelAnimationFrame(frame);
	};
}
