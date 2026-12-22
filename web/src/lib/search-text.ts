import words from './search-words.json';
import type { HomeTool } from './site-config';

/**
 * Text as the tool search compares it (roadmap Stage 1.6): lower case; no Arabic diacritics or
 * tatweel; أ إ آ ٱ → ا, ى → ي, ة → ه — so «فاتوره» finds «فاتورة» and «اضافه» finds «إضافة».
 */
export function normalize(s: string): string {
	return s
		.toLowerCase()
		.replace(/[ً-ٰٟـ]/g, '')
		.replace(/[أإآٱ]/g, 'ا')
		.replace(/ى/g, 'ي')
		.replace(/ة/g, 'ه')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Everything a tool can be found by: names and descriptions in both languages, keywords, formats. */
export function haystack(e: HomeTool): string {
	const { tool } = e;
	return normalize(
		[
			tool.id,
			e.ar.name,
			e.ar.desc,
			e.en.name,
			e.en.desc,
			...tool.i18n.ar.keywords,
			...tool.i18n.en.keywords,
			...tool.from,
			...tool.to
		].join(' ')
	);
}

/** Every word of the query must appear (in any order). An empty query matches everything. */
export function matches(hay: string, query: string): boolean {
	const q = normalize(query);
	return !q || q.split(' ').every((w) => hay.includes(w));
}

// ---- What people really type (docs/QUALITY-REVIEW.md, job 7) ----

const PHRASES = Object.entries(words.phrases as Record<string, string>)
	.map(([said, meant]) => [normalize(said), normalize(meant)] as const)
	.sort((a, b) => b[0].length - a[0].length);
const STOP = new Set(words.stop.map(normalize));
const EXTRA = words.tools as Record<string, string>;
const PAGES = words.pages as Record<string, string>;

/** Words of a text, without punctuation; an Arabic word also counts without its «ال». */
function wordsOf(text: string): string[] {
	const out = new Set<string>();
	for (const w of normalize(text).split(/[^\p{L}\p{N}]+/u)) {
		if (!w) continue;
		out.add(w);
		if (w.length > 4 && w.startsWith('ال')) out.add(w.slice(2));
	}
	return [...out];
}

/** The query as words: spellings as heard become the written word, joining words go. */
export function queryWords(query: string): string[] {
	let q = ` ${normalize(query).replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
	for (const [said, meant] of PHRASES) q = q.replace(new RegExp(` (?:ال|لل|بال|[لبو])?${said}(?= )`, 'g'), ` ${meant}`);
	const all = q.trim().split(' ').filter(Boolean);
	const kept = all.filter((w) => !STOP.has(w));
	return kept.length ? kept : all;
}

/** «للصور», «بالصور», «وصور» are «صور» with a letter in front. */
const bare = (w: string) => [w, ...(w.length > 3 ? [w.replace(/^(لل|بال|وال|ال)/, ''), w.replace(/^[لبو]/, '')] : [])].filter((x, i, a) => x.length > 1 && a.indexOf(x) === i);

/** One typing slip: a letter changed, missing, added, or two swapped. */
function slip(a: string, b: string): boolean {
	if (Math.abs(a.length - b.length) > 1) return false;
	let i = 0;
	while (i < a.length && i < b.length && a[i] === b[i]) i++;
	const rest = (x: number, y: number) => a.slice(i + x) === b.slice(i + y);
	return rest(1, 1) || rest(1, 0) || rest(0, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(2, 2));
}

export type Entry = { name: string[]; all: string[] };
export const entry = (name: string, rest: string): Entry => ({ name: wordsOf(name), all: wordsOf(`${name} ${rest}`) });
export const toolEntry = (e: HomeTool, label = ''): Entry => entry(`${e.ar.name} ${e.en.name} ${label}`, `${haystack(e)} ${EXTRA[e.id] ?? ''}`);
export const pageEntry = (id: string, names: string): Entry => entry(names, PAGES[id] ?? '');

const has = (list: string[], w: string, loose: boolean) =>
	bare(w).some((b) => list.some((x) => x.startsWith(b) || (loose && b.length >= 3 && x.length >= 3 && slip(b, x))));

/**
 * 2: every word is in the name. 1: every word is somewhere in what the tool can be found by.
 * 0: not this one. `loose` forgives one typing slip per word; use it when nothing was found without.
 */
export function rank(e: Entry, query: string[], loose = false): 0 | 1 | 2 {
	if (!query.length) return 1;
	if (query.every((w) => has(e.name, w, loose))) return 2;
	return query.every((w) => has(e.all, w, loose)) ? 1 : 0;
}

/**
 * Ranks a list: by name first, then the rest, each kept in the order given (put the common tools
 * first). Typing slips are forgiven only when nothing at all was found without them.
 */
export function search<T>(items: T[], entryOf: (item: T) => Entry, query: string): { named: T[]; near: T[] } {
	const q = queryWords(query);
	for (const loose of [false, true]) {
		const named: T[] = [];
		const near: T[] = [];
		for (const item of items) {
			const r = rank(entryOf(item), q, loose);
			if (r === 2) named.push(item);
			else if (r === 1) near.push(item);
		}
		if (named.length || near.length) return { named, near };
	}
	return { named: [], near: [] };
}
