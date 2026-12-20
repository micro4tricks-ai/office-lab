import { allPages, blob, thumbKey, type ScanPage } from './store';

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
