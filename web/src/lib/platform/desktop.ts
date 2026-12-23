/** What the desktop app's shell does for the page (apps/desktop/desk.mjs and phone.mjs answer). */
const post = async <T>(path: string, body?: BodyInit) => (await (await fetch(`/api/${path}`, { method: 'POST', body })).json()) as T;

/** Files by number, from an address that lists them. */
export async function readList(address: string, from = 0): Promise<File[]> {
	const list = (await (await fetch(address)).json()) as { name: string; type: string }[];
	const out: File[] = [];
	for (let i = from; i < list.length; i++) out.push(new File([await (await fetch(`${address}/${i}`)).blob()], list[i].name, { type: list[i].type }));
	return out;
}

export type Folder = { token: string; path: string };
/** Asks for a folder with the system's own dialog; null when the person changed their mind. */
export async function chooseFolder(): Promise<Folder | null> {
	const r = await post<{ token: string | null; path: string }>('folder');
	return r.token ? { token: r.token, path: r.path } : null;
}
/** Writes one file there under a free name (never over another); returns the name it got. */
export async function saveInto(folder: Folder, name: string, bytes: Uint8Array): Promise<string> {
	const r = await post<{ name?: string; code?: string }>(`folder/${folder.token}/${encodeURIComponent(name)}`, bytes as Uint8Array<ArrayBuffer>);
	if (!r.name) throw new Error(`not saved: ${r.code}`);
	return r.name;
}
export const showFolder = (folder: Folder) => post(`folder/${folder.token}`);

/** The file the save dialog wrote after `since` (the dialog can stay open for long, or be closed without saving). */
export type Saved = { name: string; folder: string; at: number };
export async function savedSince(since: number, wait = 120_000): Promise<Saved | null> {
	for (const end = Date.now() + wait; Date.now() < end; await new Promise((r) => setTimeout(r, 600))) {
		const r = (await (await fetch(`/api/saved/${since}`)).json()) as Partial<Saved>;
		if (r.at) return r as Saved;
	}
	return null;
}
export const showSaved = () => post('saved');

/** The taskbar's progress, 0…1; null takes it away. */
export const taskbar = (ratio: number | null) => void fetch(`/api/progress/${ratio === null ? 'off' : ratio.toFixed(3)}`, { method: 'POST' }).catch(() => {});

/** The right-click actions in Windows. */
export const menuState = async () => (await (await fetch('/api/menu')).json()) as { possible: boolean; on: boolean };
export const setMenu = (on: boolean, lang: string) => post<{ ok: boolean }>(`menu/${on ? 'on' : 'off'}/${lang}`);

/** Pictures from the phone: opens the door and gives its addresses; `came` reads what is new since `from`. */
export const openPhone = async () => (await post<{ urls: string[] }>('phone')).urls;
export const closePhone = () => void fetch('/api/phone', { method: 'DELETE' }).catch(() => {});
export const came = (from: number) => readList('/api/phone', from);
