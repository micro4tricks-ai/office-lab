import type { HomeTool } from './site-config';

/**
 * Text as the tool search compares it (roadmap Stage 1.6): lower case; no Arabic diacritics or
 * tatweel; أ إ آ ٱ → ا, ى → ي, ة → ه — so «فاتوره» finds «فاتورة» and «اضافه» finds «إضافة».
 */
export function normalize(s: string): string {
	return s
		.toLowerCase()
		.replace(/[ً-ٰٟـ]/g, '')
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
