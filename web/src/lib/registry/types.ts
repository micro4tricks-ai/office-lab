export type Lang = 'ar' | 'en';
export const LANGS: Lang[] = ['ar', 'en'];

export type Category = 'image' | 'pdf' | 'document' | 'data' | 'office' | 'files' | 'ebook' | 'media' | 'ocr';
export const CATEGORIES: Category[] = ['pdf', 'image', 'document', 'data', 'office', 'ocr', 'files', 'ebook', 'media'];

/** A file as it crosses the worker boundary. `note` is an optional i18n key shown with a result. */
export type FileData = { name: string; type: string; bytes: Uint8Array; note?: NoteKey };

/** Short remarks an adapter can attach to an output (keys in i18n `note.*`). */
export type NoteKey =
	| 'kept-original'
	| 'metadata-removed'
	| 'no-metadata'
	| 'orientation-applied'
	| 'target-missed'
	| 'identical'
	| 'ocr-limit'
	| 'no-form';

export type ErrorCode =
	| 'wrong-type'
	| 'too-big'
	| 'password'
	| 'corrupted'
	| 'pages'
	| 'nothing'
	| 'unknown'
	// The device ran out of memory on this file.
	| 'memory'
	// The browser can't decode or encode this audio/video codec.
	| 'codec'
	// Needs WebGPU (a model too slow on the CPU).
	| 'gpu'
	// From the server version:
	| 'options'
	| 'busy'
	| 'timeout'
	| 'offline'
	// Server limits (the numbers come from /api/capabilities):
	| 'too-many-files'
	| 'daily-limit'
	// Switched off in the admin dashboard.
	| 'disabled'
	// An ebook with the publisher's copy protection.
	| 'drm'
	// Desktop app: the tool's helper program is not on the computer yet.
	| 'engine'
	| 'cancelled'
	// Saving into a chosen folder (desktop app).
	| 'space'
	| 'write';

export class ConvertError extends Error {
	constructor(
		public code: ErrorCode,
		message: string = code
	) {
		super(message);
	}
}

/** One page in an organized PDF: which source page, and extra rotation. */
export type PagePlan = { src: number; rotate: number };
/**
 * Something drawn on a page (signature, text, image), already as PNG. Position and size are
 * fractions of the page as the reader sees it; (x, y) is the top-left corner.
 */
export type Placement = { page: number; x: number; y: number; w: number; h: number; png: FileData; label?: string; free?: boolean };
export type FormValues = Record<string, string | boolean>;

export type OptionValue = string | number | boolean | FileData | null | PagePlan[] | Placement[] | FormValues;
export type Options = Record<string, OptionValue>;

/** Every engine sits behind this, so any library can be swapped later. */
export type Adapter = {
	convert(input: FileData, options: Options, onProgress?: (ratio: number) => void): Promise<FileData[]>;
	/** For tools with `combine`: all files in one job (merge, images → PDF, compare). */
	combine?(inputs: FileData[], options: Options, onProgress?: (ratio: number) => void): Promise<FileData[]>;
};

type Text = { ar: string; en: string };

/** Show an option only while another option has one of these values. */
type When = { when?: { id: string; in: (string | number | boolean)[] } };

export type OptionSpec = When &
	(
		| { id: string; type: 'select'; label: Text; default: string; choices: { value: string; label: Text }[] }
		| { id: string; type: 'range' | 'number'; label: Text; default: number; min: number; max: number; step?: number; unit?: string }
		| { id: string; type: 'checkbox'; label: Text; default: boolean }
		| { id: string; type: 'text'; label: Text; default: string; secret?: boolean; required?: boolean; placeholder?: Text }
		| { id: string; type: 'color'; label: Text; default: string }
		/** A second file the tool needs (e.g. a logo); not a batch input. `accept`: input accept list (default images). */
		| { id: string; type: 'image'; label: Text; default: null; accept?: string }
	);

type ToolText = { title: string; desc: string; keywords: string[] };

export type WidgetKey = 'markdown' | 'tafqeet' | 'hijri' | 'arabic-text' | 'vat' | 'qr' | 'barcode' | 'web-capture' | 'invoice' | 'password' | 'translate';

export type Tool = {
	id: string;
	category: Category;
	/** Accepted extensions (no dot) and/or MIME types. */
	from: string[];
	/** Output formats; [] for operations like merge. */
	to: string[];
	runtime: 'browser' | 'server';
	/** Adapter name, a key of `engines` in lib/adapters. */
	engine: string;
	load: () => Promise<Adapter>;
	/** Fixed options for this tool, merged under the user's (lets one engine serve several tools). */
	params?: Options;
	options?: OptionSpec[];
	maxMB: number;
	batch: boolean;
	/** All files become ONE job (order matters, user can reorder). */
	combine?: { min: number; max?: number };
	/** An interactive step before converting; it writes options.plan / .items / .fields. */
	editor?: 'organize' | 'place' | 'form';
	/** A page of its own instead of the file runner (editors, calculators, generators). */
	widget?: WidgetKey;
	/**
	 * For some choices the work is another tool's (the apps: the strongest PDF compression is the
	 * helper program's). `options` turns this tool's options into that tool's.
	 */
	via?: {
		tool: string;
		when: { id: string; in: string[] };
		options: (o: Options) => Options;
		/** Options for this tool's own way too, where it may win: both run and the smaller result is kept. */
		own?: (o: Options) => Options | null;
	};
	/** The apps gave this tool another tool's job: Home takes its description from here, not from the site's list. */
	absorbs?: string;
	/** The apps show this tool as part of another one: off Home and the lists, its own page still works. */
	mergedInto?: string;
	i18n: Record<Lang, ToolText>;
};
