import bundled from './site-config.json';
import { API_URL, HAS_SERVER } from './config';
import { tools as registry } from './registry/tools';
import { CATEGORIES, type Category, type Lang, type Tool } from './registry/types';

/**
 * How the homepage presents the tools: which are shown, in what order, which are featured, their
 * category, names and descriptions — plus site-wide settings (announcement banner, business CTA).
 *
 * The tools themselves (what they accept, how they run, their own pages and SEO) stay in
 * registry/tools.ts; a unit test keeps this file in step with it (UPDATE_SITE_CONFIG=1 to sync).
 * The admin dashboard (roadmap Stage 3 B) will edit this same structure through the API; until
 * then — and whenever the API can't be reached — the homepage uses the copy bundled here.
 */
export type ToolText = { name: string; desc: string };

export type ToolEntry = {
	id: string;
	enabled: boolean;
	order: number;
	featured: boolean;
	category: Category;
	/** Where the tool runs: on the visitor's device, or on the server (server version only). */
	runsOn: 'device' | 'server';
	/** File types the tool takes: extensions and MIME types, '*' = anything (for suggestions). */
	accepts: string[];
} & Record<Lang, ToolText>;

export type Notice = { enabled: boolean; link: string } & Record<Lang, string>;

export type SiteConfig = {
	version: 1;
	/** A line above the page (news, maintenance). */
	banner: Notice;
	/** The owner's business call to action (e.g. the ERP page). */
	cta: Notice;
	tools: ToolEntry[];
};

export const BUNDLED = bundled as SiteConfig;

/** A tool as the homepage shows it: the config's entry plus the registry tool (link, formats). */
export type HomeTool = ToolEntry & { tool: Tool };

/** Enabled tools the registry knows, in the configured order. */
export function homeTools(cfg: SiteConfig = BUNDLED, all: Tool[] = registry): HomeTool[] {
	const byId = new Map(all.map((t) => [t.id, t]));
	return cfg.tools
		.filter((e) => e.enabled && byId.has(e.id) && !byId.get(e.id)!.mergedInto && CATEGORIES.includes(e.category))
		.sort((a, b) => a.order - b.order)
		.map((e) => {
			const tool = byId.get(e.id)!;
			// The apps do some of the server's work themselves.
			const told = tool.absorbs ? { ar: { ...e.ar, desc: tool.i18n.ar.desc }, en: { ...e.en, desc: tool.i18n.en.desc } } : {};
			return { ...e, ...told, runsOn: tool.runtime === 'browser' ? 'device' : e.runsOn, tool };
		});
}

/**
 * The config the dashboard saved, completed from the bundled copy: tools added to the site after
 * the last save appear (at the end, as bundled), so a new release never hides a tool by accident.
 */
export function mergeConfig(base: SiteConfig, saved: SiteConfig | null): SiteConfig {
	if (!saved || saved.version !== 1 || !Array.isArray(saved.tools)) return base;
	const known = new Set(saved.tools.map((e) => e.id));
	let last = Math.max(0, ...saved.tools.map((e) => e.order));
	const added = base.tools.filter((e) => !known.has(e.id)).map((e) => ({ ...e, order: (last += 10) }));
	return { ...base, ...saved, tools: [...saved.tools, ...added] };
}

/** The live config: the dashboard's (server version), else the bundled copy (also when offline). */
export async function loadSiteConfig(): Promise<SiteConfig> {
	if (!HAS_SERVER) return BUNDLED;
	try {
		const r = await fetch(`${API_URL}/api/site-config`, { cache: 'no-cache' });
		if (!r.ok) return BUNDLED;
		const { config } = (await r.json()) as { config: SiteConfig | null };
		return mergeConfig(BUNDLED, config);
	} catch {
		return BUNDLED;
	}
}

let live: Promise<SiteConfig> | null = null;

/** loadSiteConfig() once per page load, shared by the layout (banner), homepage and tool pages. */
export const siteConfig = (): Promise<SiteConfig> => (live ??= loadSiteConfig());

/** Only http(s) links or same-site paths are followed (never javascript: and the like). */
export function safeLink(link: string): string | null {
	const l = link.trim();
	if (/^\/(?!\/)/.test(l)) return l;
	try {
		const u = new URL(l);
		return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
	} catch {
		return null;
	}
}
