import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { tools } from '../../src/lib/registry/tools';
import { CATEGORIES } from '../../src/lib/registry/types';
import { BUNDLED, homeTools, mergeConfig, safeLink, type SiteConfig, type ToolEntry } from '../../src/lib/site-config';

const FILE = fileURLToPath(new URL('../../src/lib/site-config.json', import.meta.url));

// The "Most used" row (roadmap Stage 1, step 5): tools that run on the device, so they work everywhere.
const FEATURED = ['compress-pdf', 'merge-pdf', 'split-pdf', 'image-to-pdf', 'pdf-to-image', 'sign-pdf', 'compress-image', 'ocr-pdf'];

const read = (): SiteConfig => JSON.parse(readFileSync(FILE, 'utf-8'));

/** The config the registry implies, keeping every edit already made to the current file. */
function synced(current: SiteConfig | null): SiteConfig {
	const old = new Map((current?.tools ?? []).map((e) => [e.id, e]));
	const first = !current?.tools.length;
	let next = Math.max(0, ...(current?.tools ?? []).map((e) => e.order));
	const entries: ToolEntry[] = tools.map((t, i) => {
		const runsOn = t.runtime === 'server' ? 'server' : 'device';
		const kept = old.get(t.id);
		if (kept) return { ...kept, runsOn, accepts: kept.accepts ?? [...t.from] };
		return {
			id: t.id,
			enabled: true,
			order: first ? (i + 1) * 10 : (next += 10),
			featured: first && FEATURED.includes(t.id),
			category: t.category,
			runsOn,
			accepts: [...t.from],
			ar: { name: t.i18n.ar.title, desc: t.i18n.ar.desc },
			en: { name: t.i18n.en.title, desc: t.i18n.en.desc }
		};
	});
	return {
		version: 1,
		banner: current?.banner ?? { enabled: false, link: '', ar: '', en: '' },
		cta: current?.cta ?? {
			enabled: false,
			link: '',
			ar: 'هل تريد أتمتة هذا في شركتك؟',
			en: 'Want this automated in your company?'
		},
		tools: entries
	};
}

describe('site config (src/lib/site-config.json)', () => {
	it('lists every registry tool once (UPDATE_SITE_CONFIG=1 to sync)', () => {
		let current: SiteConfig | null = null;
		try {
			current = read();
		} catch {
			/* first run */
		}
		const want = synced(current);
		if (process.env.UPDATE_SITE_CONFIG) {
			writeFileSync(FILE, JSON.stringify(want, null, '\t') + '\n');
			current = want;
		}
		expect(current, 'run with UPDATE_SITE_CONFIG=1').toEqual(want);
	});

	it('has valid entries', () => {
		const cfg = read();
		const ids = cfg.tools.map((e) => e.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(new Set(cfg.tools.map((e) => e.order)).size).toBe(ids.length);
		for (const e of cfg.tools) {
			expect(CATEGORIES, e.id).toContain(e.category);
			for (const lang of ['ar', 'en'] as const) {
				expect(e[lang].name.trim(), `${e.id} ${lang}`).not.toBe('');
				expect(e[lang].desc.trim(), `${e.id} ${lang}`).not.toBe('');
			}
		}
		// The "Most used" row: 8 tools (which ones is the owner's choice, in the file or the dashboard).
		expect(cfg.tools.filter((e) => e.featured)).toHaveLength(8);
	});

	it('the homepage shows enabled tools in order', () => {
		const cfg = read();
		const off = cfg.tools[0].id;
		const edited: SiteConfig = {
			...cfg,
			tools: cfg.tools.map((e, i) => (i === 0 ? { ...e, enabled: false } : i === 1 ? { ...e, order: -1 } : e))
		};
		const shown = homeTools(edited);
		expect(shown.map((h) => h.id)).not.toContain(off);
		expect(shown[0].id).toBe(cfg.tools[1].id);
		expect(shown).toHaveLength(cfg.tools.length - 1);
		// Ids the registry doesn't know (a removed tool) are skipped, not crashed on.
		expect(homeTools({ ...cfg, tools: [...cfg.tools, { ...cfg.tools[0], id: 'gone', enabled: true }] })).toHaveLength(cfg.tools.length);
	});

	it('only follows safe links', () => {
		expect(safeLink('https://example.com/erp')).toBe('https://example.com/erp');
		expect(safeLink('/ar/about/')).toBe('/ar/about/');
		expect(safeLink('javascript:alert(1)')).toBeNull();
		expect(safeLink('//evil.example')).toBeNull();
		expect(safeLink('')).toBeNull();
	});

	it('a saved config wins; tools added to the site later still appear (roadmap Stage 3 B2)', () => {
		expect(mergeConfig(BUNDLED, null)).toBe(BUNDLED);
		const [first, ...rest] = BUNDLED.tools;
		const saved: SiteConfig = { ...BUNDLED, banner: { ...BUNDLED.banner, enabled: true, ar: 'خبر', en: 'News' }, tools: [{ ...first, enabled: false }, ...rest.slice(0, -1)] };
		const merged = mergeConfig(BUNDLED, saved);
		expect(merged.banner.enabled).toBe(true);
		expect(merged.tools.find((e) => e.id === first.id)!.enabled).toBe(false); // the dashboard's choice
		const newest = BUNDLED.tools.at(-1)!;
		const back = merged.tools.find((e) => e.id === newest.id)!; // missing from the save: comes back
		expect(back.enabled).toBe(true);
		expect(back.order).toBeGreaterThan(Math.max(...saved.tools.map((e) => e.order)));
		expect(homeTools(merged).map((e) => e.id)).not.toContain(first.id);
	});

	it('the server knows every tool id, to accept device statistics only for real tools', () => {
		const file = fileURLToPath(new URL('../../../server/app/known_tools.json', import.meta.url));
		const want = JSON.stringify(tools.map((t) => t.id).sort(), null, '\t') + '\n';
		if (process.env.UPDATE_SITE_CONFIG) writeFileSync(file, want);
		expect(readFileSync(file, 'utf-8'), 'run with UPDATE_SITE_CONFIG=1').toBe(want);
	});
});
