import { platform } from './platform';

declare const __API_URL__: string;

/**
 * PUBLIC_API_URL at build time: '' = no server (GitHub Pages), 'self' = same site (the Docker
 * version, Caddy proxies /api), or another origin such as https://api.example.com.
 */
const RAW: string = __API_URL__;
export const HAS_SERVER = RAW !== '';
/** The desktop app answers the same addresses itself (apps/desktop/local.mjs); nothing leaves the computer. */
const answered = () => HAS_SERVER || platform() === 'desktop';
export const API_URL = RAW === 'self' ? '' : RAW.replace(/\/+$/, '');

export const REPO_URL = 'https://github.com/micro4tricks-ai/office-lab';

/** Minutes after which the server deletes a job's files at the latest, when it can't be asked. */
export const DELETE_AFTER_MIN = 10;

export type ServerInfo = {
	/** Tool ids the server can run (empty without a server). */
	tools: Set<string>;
	maxMB: number;
	maxFiles: number;
	/** Conversions per visitor per day; 0 = no limit. */
	dailyJobs: number;
	deleteAfterMin: number;
	/** Desktop app: which helper program a tool needs (tool id → pack id). */
	packs: Record<string, string>;
};

let info: Promise<ServerInfo> | null = null;
let known: ServerInfo | null = null;

/** Numbers for server error messages ({mb}, {files}, {jobs}): the server's, once it has answered. */
export function errorVars(): Record<string, number> {
	const s = known ?? { maxMB: 100, maxFiles: 40, dailyJobs: 100 };
	return { mb: s.maxMB, files: s.maxFiles, jobs: s.dailyJobs };
}

/** What the server can do and its limits (from /api/capabilities); defaults when there is none. */
export function serverInfo(): Promise<ServerInfo> {
	const none = (): ServerInfo => ({ tools: new Set(), maxMB: 100, maxFiles: 40, dailyJobs: 0, deleteAfterMin: DELETE_AFTER_MIN, packs: {} });
	if (!answered()) return Promise.resolve(none());
	info ??= fetch(`${API_URL}/api/capabilities`)
		.then((r) => (r.ok ? r.json() : {}))
		.then((j: Partial<Omit<ServerInfo, 'tools'>> & { tools?: string[] }) => {
			const d = none();
			const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback);
			return {
				tools: new Set(j.tools ?? []),
				maxMB: num(j.maxMB, d.maxMB),
				maxFiles: num(j.maxFiles, d.maxFiles),
				dailyJobs: num(j.dailyJobs, d.dailyJobs),
				deleteAfterMin: num(j.deleteAfterMin, d.deleteAfterMin) || d.deleteAfterMin,
				packs: j.packs ?? {}
			};
		})
		.then((s) => (known = s))
		.catch(none);
	return info;
}

/** Tool ids the server says it can run; empty set when there is no server. */
export const serverCapabilities = (): Promise<Set<string>> => serverInfo().then((i) => i.tools);
