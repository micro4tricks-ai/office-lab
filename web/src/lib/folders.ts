/** Every file in what was dropped, folders included (in order of name; hidden files are left out). */
export async function droppedFiles(dt: DataTransfer | null): Promise<File[]> {
	// The entries must be taken at once: the list is empty after the first wait.
	const entries = [...(dt?.items ?? [])].map((i) => i.webkitGetAsEntry?.()).filter((e) => !!e);
	if (!entries.some((e) => e.isDirectory)) return [...(dt?.files ?? [])];
	const out: File[] = [];
	const walk = async (e: FileSystemEntry): Promise<void> => {
		if (e.name.startsWith('.')) return;
		if (e.isFile) return void out.push(await new Promise<File>((ok, no) => (e as FileSystemFileEntry).file(ok, no)));
		const reader = (e as FileSystemDirectoryEntry).createReader();
		const inside: FileSystemEntry[] = [];
		for (;;) {
			const some = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no)); // a hundred at a time
			if (!some.length) break;
			inside.push(...some);
		}
		for (const x of inside.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) await walk(x);
	};
	for (const e of entries) await walk(e);
	return out;
}
export const visibleFiles = (list: Iterable<File>) => [...list].filter((f) => !`/${f.webkitRelativePath || f.name}`.includes('/.'));
