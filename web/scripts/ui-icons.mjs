// Builds src/lib/ui-icons.json: the Phosphor icons (MIT) the interface uses, found in the source.
// Run after using a new name in <Ui name="…">: node scripts/ui-icons.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assets = join(root, 'node_modules/@phosphor-icons/core/assets');
const known = new Set(readdirSync(join(assets, 'regular')).map((f) => f.replace(/\.svg$/, '')));
const used = new Set();
for (const f of readdirSync(join(root, 'src'), { recursive: true })) {
	if (!/\.(svelte|ts)$/.test(f)) continue;
	const text = readFileSync(join(root, 'src', f), 'utf8');
	if (!/\bUi\b|IconName|ui-icon:/.test(text)) continue;
	for (const [, name] of text.matchAll(/['"]([a-z]+(?:-[a-z]+)*)['"]/g)) if (known.has(name)) used.add(name);
}
const inner = (svg) => svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const out = {};
for (const name of [...used].sort())
	for (const w of ['regular', 'bold', 'fill', 'duotone'])
		out[`${name}:${w}`] = inner(readFileSync(join(assets, w, w === 'regular' ? `${name}.svg` : `${name}-${w}.svg`), 'utf8'));
writeFileSync(join(root, 'src/lib/ui-icons.json'), JSON.stringify(out, null, '\t') + '\n');
console.log(`ui-icons: ${used.size} icons`);
