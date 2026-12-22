// Writes models.json: the AI models the desktop app can download, by the tool that needs them,
// from web/scripts/models.json (revisions and SHA-256) and the sizes of the files in web/static/models.
// Run after changing web/scripts/models.json: node make-models.mjs
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, '../../web');
const pinned = JSON.parse(readFileSync(join(web, 'scripts/models.json'), 'utf8'));
const GROUPS = {
	translate: ['Xenova/opus-mt-en-ar', 'Xenova/opus-mt-ar-en'],
	background: ['Xenova/modnet', 'onnx-community/BiRefNet_lite-ONNX'],
	upscale: ['CoderViking/realesr-general-x4v3-onnx']
};
const out = {};
for (const [id, repos] of Object.entries(GROUPS))
	out[id] = repos.flatMap((repo) =>
		Object.entries(pinned[repo].files).map(([file, sha256]) => ({
			path: `${repo}/${file}`,
			url: `https://huggingface.co/${repo}/resolve/${pinned[repo].revision}/${file}`,
			sha256,
			size: statSync(join(web, 'static/models', repo, file)).size
		}))
	);
const all = Object.keys(pinned).sort().join();
if (all !== Object.values(GROUPS).flat().sort().join()) throw new Error('a model in web/scripts/models.json belongs to no tool here');
writeFileSync(join(here, 'models.json'), JSON.stringify(out, null, '\t') + '\n');
for (const [id, files] of Object.entries(out)) console.log(id, files.length, 'files', Math.round(files.reduce((n, f) => n + f.size, 0) / 1e6), 'MB');
