import type { OptionSpec, Options, Tool } from './types';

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
							{ value: 'smallest', label: { ar: 'أصغر حجم ممكن', en: 'Smallest possible' } },
							{ value: 'target', label: { ar: 'حجم محدد', en: 'Target size' } }
						]
					},
					{ id: 'target_mb', type: 'number', label: { ar: 'الحجم المطلوب', en: 'Target size' }, default: 2, min: 0.05, max: 500, step: 0.1, unit: 'MB', when: { id: 'level', in: ['target'] } }
				],
				via: {
					tool: 'compress-pdf-strong',
					when: { id: 'level', in: ['smallest', 'target'] },
					options: (o): Options => (o.level === 'target' ? { mode: 'target', target_mb: o.target_mb } : { mode: 'level', level: 'screen' })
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

/** Who does the work for these options: the tool, or the other tool it hands some choices to. */
export function doer(tool: Tool, options: Options, byId: (id: string) => Tool | undefined): { tool: Tool; options: Options } {
	const via = tool.via;
	const other = via && via.when.in.includes(String(options[via.when.id])) ? byId(via.tool) : undefined;
	return other && via ? { tool: other, options: { ...via.options(options), uiLang: options.uiLang ?? null } } : { tool, options };
}
