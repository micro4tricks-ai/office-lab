import { API_URL } from '../config';

/** Calls to /api/admin/* (and the public config/stats endpoints) with the session cookie. */
export class AdminError extends Error {
	constructor(
		public code: string,
		public status: number
	) {
		super(code);
	}
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
	const res = await fetch(`${API_URL}${path}`, {
		method: init.method ?? 'GET',
		credentials: 'same-origin',
		headers: init.body === undefined ? {} : { 'content-type': 'application/json' },
		body: init.body === undefined ? undefined : JSON.stringify(init.body)
	}).catch(() => null);
	if (!res) throw new AdminError('offline', 0);
	let data: unknown = null;
	try {
		data = await res.json();
	} catch {
		/* empty or not JSON */
	}
	if (!res.ok) throw new AdminError((data as { code?: string } | null)?.code ?? 'unknown', res.status);
	return data as T;
}
