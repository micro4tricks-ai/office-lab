import { BASE } from './seo';

/** Tools that need an AI model the apps don't carry (it is downloaded; roadmap Stage 3): one of its files. */
const MODEL: Record<string, string> = {
	'translate-document': 'Xenova/opus-mt-en-ar/config.json',
	'remove-background': 'Xenova/modnet/config.json',
	'upscale-image': 'CoderViking/realesr-general-x4v3-onnx/realesr-general-x4v3.onnx'
};

/** False only when the tool needs a model and it is not on this device. */
export async function modelHere(tool: string): Promise<boolean> {
	if (!MODEL[tool]) return true;
	try {
		return (await fetch(`${BASE}/models/${MODEL[tool]}`, { method: 'HEAD' })).ok;
	} catch {
		return false;
	}
}
