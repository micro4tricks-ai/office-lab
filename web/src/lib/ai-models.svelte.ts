/**
 * The AI models three tools need, in the desktop app: what is here, and downloading or deleting
 * one (apps/desktop/models.mjs answers). Elsewhere the list stays empty.
 */
import { platform } from './platform';

export type ModelId = 'translate' | 'background' | 'upscale';
export type Model = { id: ModelId; size: number; state: 'none' | 'downloading' | 'ready' | 'failed'; done: number; error?: 'network' | 'checksum' | 'space' };

/** The model each tool needs. */
export const MODEL_OF: Record<string, ModelId> = { 'translate-document': 'translate', 'remove-background': 'background', 'upscale-image': 'upscale' };

export const models = $state<{ list: Model[] }>({ list: [] });
let timer: ReturnType<typeof setTimeout> | undefined;

/** Asks how things are; keeps asking while something is being downloaded. */
export async function loadModels(): Promise<Model[]> {
	if (platform() !== 'desktop') return [];
	clearTimeout(timer);
	try {
		const res = await fetch('/api/ai-models');
		if (res.ok) models.list = (await res.json()) as Model[];
	} catch (e) {
		console.warn('[office-lab] models:', e);
	}
	if (models.list.some((m) => m.state === 'downloading')) timer = setTimeout(loadModels, 700);
	return models.list;
}
export async function getModel(id: ModelId) {
	await fetch(`/api/ai-models/${id}`, { method: 'POST' });
	await loadModels();
}
/** Stops a download or deletes the model. */
export async function dropModel(id: ModelId) {
	await fetch(`/api/ai-models/${id}`, { method: 'DELETE' });
	await loadModels();
}
