import { downloadFile, downloadZip } from './download';
import { t } from './i18n';
import { canShareFiles, platform, shareFiles } from './platform';
import type { FileData, Lang } from './registry/types';
import { say } from './toast.svelte';

/** Saving from a result page, with a word about where the file went (or that it could not be saved). */
async function tell(lang: Lang, saving: Promise<unknown> | unknown) {
	try {
		await saving;
		// The desktop and the browser show their own save dialog or download bar.
		if (platform() === 'android') say(t(lang, 'save.android'));
	} catch (e) {
		console.error('[office-lab] save:', e);
		say(t(lang, 'save.failed'));
	}
}
export const saveOne = (lang: Lang, file: FileData) => tell(lang, downloadFile(file));
export const saveAll = (lang: Lang, files: FileData[]) => tell(lang, downloadZip(files));

const asFiles = (files: FileData[]) => files.map((f) => new File([f.bytes as Uint8Array<ArrayBuffer>], f.name, { type: f.type }));
export const canShare = (files: FileData[]) => canShareFiles(asFiles(files));
export async function share(files: FileData[]) {
	await shareFiles(asFiles(files)).catch((e) => console.warn('[office-lab] share:', e)); // closed without sharing, mostly
}
