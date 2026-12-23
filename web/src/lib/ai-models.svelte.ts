/**
 * The AI models three tools need, in the apps: what is here, and downloading or deleting one
 * (apps/desktop/models.mjs answers on the desktop, the app's own part on Android). On the website
 * the list stays empty.
 */
import { android, platform } from './platform';

export type ModelId = 'translate' | 'background' | 'upscale';
export type Model = { id: ModelId; size: number; state: 'none' | 'downloading' | 'ready' | 'failed'; done: number; error?: 'network' | 'checksum' | 'space' };

/** The model each tool needs. */
export const MODEL_OF: Record<string, ModelId> = { 'translate-document': 'translate', 'remove-background': 'background', 'upscale-image': 'upscale' };

export const models = $state<{ list: Model[] }>({ list: [] });
let timer: ReturnType<typeof setTimeout> | undefined;

/** Asks how things are; keeps asking while something is being downloaded. */
export async function loadModels(): Promise<Model[]> {
	const where = platform();
	if (where === 'web') return [];
	clearTimeout(timer);
	try {
		if (where === 'android') models.list = (await android<{ list: Model[] }>('models')).list;
		else {
			const res = await fetch('/api/ai-models');
			if (res.ok) models.list = (await res.json()) as Model[];
		}
	} catch (e) {
		console.warn('[office-lab] models:', e);
	}
	if (models.list.some((m) => m.state === 'downloading')) timer = setTimeout(loadModels, 700);
	return models.list;
}
export async function getModel(id: ModelId) {
	if (platform() === 'android') await android('getModel', { id });
	else await fetch(`/api/ai-models/${id}`, { method: 'POST' });
	await loadModels();
}
/** Stops a download or deletes the model. */
export async function dropModel(id: ModelId) {
	if (platform() === 'android') await android('dropModel', { id });
	else await fetch(`/api/ai-models/${id}`, { method: 'DELETE' });
	await loadModels();
}
