import type { FileData, OptionSpec, Options, Tool } from './types';

/**
 * In the apps, two pairs of look-alike tools are one tool each (owner's decision, 2026-12-22):
 * "strong PDF compression" is two more choices in Compress PDF, and "text from large PDFs" is
 * "text from PDF" without its page limit. The old tools stay in the registry (their ids keep
 * working in saved chains, right-click actions and links); they only leave Home and the lists.
 */
export function mergeLookAlikes(list: Tool[]): Tool[] {
	const has = (id: string) => list.some((t) => t.id === id);
	return list.map((t): Tool => {
		if (t.id === 'compress-pdf' && has('compress-pdf-strong')) {
			return {
				...t,
				absorbs: 'compress-pdf-strong',
				options: [
					{
						id: 'level',
						type: 'select',
						label: { ar: 'درجة الضغط', en: 'Compression' },
						default: 'medium',
						choices: [
							{ value: 'light', label: { ar: 'خفيف (أفضل جودة)', en: 'Light (best quality)' } },
							{ value: 'medium', label: { ar: 'متوسط', en: 'Medium' } },
							{ value: 'strong', label: { ar: 'قوي', en: 'Strong' } },
							{ value: 'smallest', label: { ar: 'أقوى ضغط (جودة أقل)', en: 'Strongest (lower quality)' } },
							{ value: 'target', label: { ar: 'حجم محدد', en: 'Target size' } }
						]
					},
					{ id: 'target_mb', type: 'number', label: { ar: 'الحجم المطلوب', en: 'Target size' }, default: 2, min: 0.05, max: 500, step: 0.1, unit: 'MB', when: { id: 'level', in: ['target'] } }
				],
				via: {
					tool: 'compress-pdf-strong',
					when: { id: 'level', in: ['smallest', 'target'] },
					options: (o): Options => (o.level === 'target' ? { mode: 'target', target_mb: o.target_mb } : { mode: 'level', level: 'screen' }),
					// On a file of photos the app's own way can beat the helper program: both run, the smaller is kept.
					own: () => ({ level: 'strong' })
				},
				i18n: {
					ar: { ...t.i18n.ar, desc: 'صغّر حجم الملف ويبقى النص واضحًا، أو حدّد الحجم الذي تريده (مثلًا 2 ميجابايت لرفعه على موقع).', keywords: [...t.i18n.ar.keywords, 'حجم محدد'] },
					en: { ...t.i18n.en, desc: 'Shrink the file while the text stays sharp, or name the size you need (e.g. 2 MB for an upload).', keywords: [...t.i18n.en.keywords, 'target size'] }
				}
			};
		}
		if (t.id === 'ocr-pdf' && has('ocr-pdf-server')) {
			return {
				...t,
				absorbs: 'ocr-pdf-server',
				params: { ...t.params, allPages: true },
				i18n: {
					ar: { ...t.i18n.ar, desc: 'اجعل ملف PDF الممسوح ضوئيًا قابلًا للبحث والنسخ، أو استخرج نصه، مهما كان عدد صفحاته.' },
					en: { ...t.i18n.en, desc: 'Make a scanned PDF searchable and copyable, or get its text, any number of pages.' }
				}
			};
		}
		if (t.id === 'compress-pdf-strong' && has('compress-pdf')) return { ...t, mergedInto: 'compress-pdf' };
		if (t.id === 'ocr-pdf-server' && has('ocr-pdf')) return { ...t, mergedInto: 'ocr-pdf' };
		return t;
	});
}

/** A tool's options, without the choices another tool would do when that tool is not on this device. */
export function optionsOf(tool: Tool, viaOk: boolean): OptionSpec[] {
	const via = tool.via;
	if (!via || viaOk) return tool.options ?? [];
	return (tool.options ?? []).map((o) =>
		o.id === via.when.id && o.type === 'select' ? { ...o, choices: o.choices.filter((c) => !via.when.in.includes(c.value)) } : o
	);
}

const weight = (list: FileData[]) => list.reduce((n, f) => n + f.bytes.length, 0);

/**
 * Runs a tool through `run`, or the tool its choices hand the work to. Where both ways can do the
 * job (`via.own`), both run and the smaller result is kept.
 */
export async function runWith(
	tool: Tool,
	options: Options,
	byId: (id: string) => Tool | undefined,
	run: (tool: Tool, options: Options) => Promise<FileData[]>
): Promise<FileData[]> {
	const d = doer(tool, options, byId);
	if (d.tool === tool) return run(tool, options);
	const own = tool.via?.own?.(options);
	const out = await run(d.tool, d.options);
	if (!own) return out;
	const mine = await run(tool, { ...options, ...own }).catch(() => null);
	if (!mine || weight(mine) >= weight(out)) return out;
	// What the other way said about a target it missed still holds if this one is all we have.
	const missed = out.some((f) => f.note === 'target-missed');
	const target = Number(options.target_mb) * 1024 * 1024;
	return mine.map((f) => ({ ...f, note: missed && !(weight(mine) <= target) ? ('target-missed' as const) : f.note === 'kept-original' ? undefined : f.note }));
}

/** Who does the work for these options: the tool, or the other tool it hands some choices to. */
export function doer(tool: Tool, options: Options, byId: (id: string) => Tool | undefined): { tool: Tool; options: Options } {
	const via = tool.via;
	const other = via && via.when.in.includes(String(options[via.when.id])) ? byId(via.tool) : undefined;
	return other && via ? { tool: other, options: { ...via.options(options), uiLang: options.uiLang ?? null } } : { tool, options };
}
