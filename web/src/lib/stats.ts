import { API_URL, HAS_SERVER } from './config';

/**
 * Anonymous counters for the admin dashboard (roadmap Stage 3 B4), sent only by the server version
 * (never from GitHub Pages): a device tool's id, whether it worked and how long it took; and the
 * words of a search that found no tool. Never a file, a file name or anything typed into a tool.
 */
function send(path: string, body: unknown) {
	if (!HAS_SERVER) return;
	fetch(`${API_URL}${path}`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
		keepalive: true
	}).catch(() => {});
}

export function reportRun(tool: string, ok: boolean, ms: number) {
	send('/api/stats/run', { tool, ok, ms: Math.max(0, Math.round(ms)) });
}

const sent = new Set<string>();

/** Once per distinct search per page load. */
export function reportNoResult(q: string) {
	const words = q.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60);
	if (words.length < 2 || sent.has(words)) return;
	sent.add(words);
	send('/api/stats/search', { q: words });
}
