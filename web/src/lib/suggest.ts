import type { HomeTool } from './site-config';

/**
 * "Give a file first" (roadmap Stage 2.2): which tools can take the files the visitor gave, most
 * relevant first. Matching uses each tool's `accepts` list in the site config (extensions and MIME
 * types, '*' = anything); nothing is uploaded or read beyond the name, type and count.
 */
export type Kind = 'pdf' | 'image' | 'sheet' | 'word' | 'slides' | 'text' | 'media' | 'ebook' | 'archive' | 'other';

const KINDS: [Kind, RegExp][] = [
	['pdf', /^pdf$/],
	['image', /^(jpe?g|png|webp|gif|bmp|tiff?|heic|heif|avif|svg|jxl)$/],
	['sheet', /^(xlsx|xls|xlsm|ods|csv|tsv)$/],
	['word', /^(docx|doc|odt|rtf)$/],
	['slides', /^(pptx|ppt|odp)$/],
	['text', /^(txt|md|markdown|html?|json|xml|yaml|yml|tex)$/],
	['media', /^(mp4|mov|mkv|webm|avi|m4v|mp3|wav|m4a|aac|ogg|opus|flac|amr)$/],
	['ebook', /^(epub|mobi|azw3?|fb2)$/],
	['archive', /^(zip)$/]
];

export const ext = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');

export function kindOf(f: File): Kind {
	const e = ext(f.name);
	for (const [k, re] of KINDS) if (re.test(e)) return k;
	if (f.type.startsWith('image/')) return 'image';
	if (f.type === 'application/pdf') return 'pdf';
	if (f.type.startsWith('video/') || f.type.startsWith('audio/')) return 'media';
	return 'other';
}

/** Most relevant first, per kind of file ("+" = several files). Others follow in config order. */
const FIRST: Record<string, string[]> = {
	pdf: ['compress-pdf', 'split-pdf', 'sign-pdf', 'pdf-to-word', 'ocr-pdf', 'pdf-to-image', 'edit-pdf', 'protect-pdf'],
	'pdf+': ['merge-pdf', 'compress-pdf', 'pdf-to-image', 'ocr-pdf'],
	image: ['compress-image', 'image-to-pdf', 'ocr-image', 'resize-image', 'remove-background', 'crop-rotate-image'],
	'image+': ['image-to-pdf', 'compress-image', 'resize-image', 'ocr-image'],
	sheet: ['excel-to-pdf', 'excel-to-csv', 'clean-data', 'remove-duplicates', 'excel-to-json'],
	'sheet+': ['merge-excel', 'excel-to-pdf', 'excel-to-csv'],
	word: ['word-to-pdf', 'word-to-html', 'word-to-markdown'],
	slides: ['powerpoint-to-pdf'],
	media: ['video-to-mp4', 'compress-video', 'video-to-mp3', 'convert-audio', 'trim-media'],
	ebook: ['ebook-convert', 'epub-to-pdf'],
	archive: ['extract-zip'],
	// A photo just taken with the camera: scan it to PDF or read its text.
	camera: ['image-to-pdf', 'ocr-image', 'compress-image']
};

/** Does the tool's accepts list take this file? */
export function takes(accepts: string[], f: File): boolean {
	return accepts.includes('*') || accepts.includes(ext(f.name)) || (!!f.type && accepts.includes(f.type));
}

export type SuggestOptions = {
	/** Server tools the server can run now (empty without a server). */
	serverTools: Set<string>;
	/** The files come from the camera button. */
	camera?: boolean;
};

export function suggest(files: File[], entries: HomeTool[], opts: SuggestOptions): HomeTool[] {
	if (!files.length) return [];
	const many = files.length > 1;
	const fits = entries.filter((e) => {
		const { tool } = e;
		if (tool.widget) return false; // their own page, no file input
		if (e.runsOn === 'server' && !opts.serverTools.has(e.id)) return false;
		if (many && !tool.batch && !tool.combine) return false;
		// Tools that combine files into one (merge) need enough of them.
		if (tool.combine && (files.length < tool.combine.min || files.length > (tool.combine.max ?? Infinity))) return false;
		return files.every((f) => takes(e.accepts, f));
	});
	const kinds = new Set(files.map(kindOf));
	const key = opts.camera ? 'camera' : kinds.size === 1 ? `${[...kinds][0]}${many ? '+' : ''}` : '';
	const first = FIRST[key] ?? FIRST[key.replace('+', '')] ?? [];
	const rank = (e: HomeTool) => {
		const i = first.indexOf(e.id);
		if (i >= 0) return i;
		// Several files: tools that combine them into one come before one-by-one tools.
		if (many && e.tool.combine) return 50;
		return e.featured ? 100 : 200;
	};
	return fits.map((e, i) => ({ e, i, r: rank(e) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.e);
}
