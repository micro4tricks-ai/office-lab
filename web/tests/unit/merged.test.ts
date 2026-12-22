import { describe, expect, it } from 'vitest';
import { doer, mergeLookAlikes, optionsOf } from '../../src/lib/registry/merged';
import { chainable } from '../../src/lib/pipeline';
import { homeTools } from '../../src/lib/site-config';
import { tools } from '../../src/lib/registry/tools';

// The apps show two pairs of look-alike tools as one tool each; the website keeps all four.
const merged = mergeLookAlikes(tools);
const byId = (id: string) => merged.find((t) => t.id === id);

describe('look-alike tools as one (the apps)', () => {
	it('takes the two extra tools off Home and keeps every other tool', () => {
		const before = homeTools(undefined, tools).map((e) => e.id);
		const after = homeTools(undefined, merged).map((e) => e.id);
		expect(before.filter((id) => !after.includes(id))).toEqual(expect.arrayContaining(['compress-pdf-strong', 'ocr-pdf-server']));
		expect(before.length - after.length).toBe(2);
	});

	it('keeps the old ids working: still in the registry, still a valid chain step', () => {
		for (const id of ['compress-pdf-strong', 'ocr-pdf-server']) {
			expect(byId(id)).toBeDefined();
			expect(chainable(byId(id)!)).toBe(true);
		}
	});

	it('Compress PDF hands "smallest" and "target size" to the strong tool, with its options', () => {
		const tool = byId('compress-pdf')!;
		expect(doer(tool, { level: 'medium' }, byId).tool.id).toBe('compress-pdf');
		const small = doer(tool, { level: 'smallest', target_mb: 2 }, byId);
		expect(small.tool.id).toBe('compress-pdf-strong');
		expect(small.options).toMatchObject({ mode: 'level', level: 'screen' });
		const target = doer(tool, { level: 'target', target_mb: 1.5, uiLang: 'ar' }, byId);
		expect(target.options).toMatchObject({ mode: 'target', target_mb: 1.5, uiLang: 'ar' });
	});

	it('does not offer those choices where the strong tool is missing (the phone)', () => {
		const tool = byId('compress-pdf')!;
		const values = (ok: boolean) => {
			const level = optionsOf(tool, ok).find((o) => o.id === 'level')!;
			return level.type === 'select' ? level.choices.map((c) => c.value) : [];
		};
		expect(values(true)).toEqual(['light', 'medium', 'strong', 'smallest', 'target']);
		expect(values(false)).toEqual(['light', 'medium', 'strong']);
	});

	it('text from PDF reads every page', () => {
		expect(byId('ocr-pdf')!.params).toMatchObject({ allPages: true });
		expect(byId('ocr-pdf')!.i18n.ar.desc).not.toMatch(/20|٢٠/);
		// Home says the same: the description comes from the merged tool.
		expect(homeTools(undefined, merged).find((e) => e.id === 'ocr-pdf')!.ar.desc).not.toMatch(/20|٢٠/);
	});

	it('the website is unchanged', () => {
		expect(tools.find((t) => t.id === 'compress-pdf')!.via).toBeUndefined();
		expect(tools.some((t) => t.mergedInto)).toBe(false);
	});
});
