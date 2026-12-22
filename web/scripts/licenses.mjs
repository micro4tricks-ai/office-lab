// Builds src/lib/licenses.json for the app's "Licences" screen: every package that goes into the
// apps, with its licence. Run after changing dependencies: node scripts/licenses.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const lock = json(join(root, 'package-lock.json')).packages;
const pkg = json(join(root, 'package.json'));
const seen = new Map();

/** Like Node: the nearest node_modules above the package that asks. */
function find(name, from) {
	for (let at = from; ; at = at.includes('node_modules/') ? at.slice(0, Math.max(0, at.lastIndexOf('/node_modules/'))) : '') {
		const key = `${at ? at + '/' : ''}node_modules/${name}`;
		if (lock[key]) return key;
		if (!at) return null;
	}
}
/** elkjs (EPL-2.0) does not fit the AGPL: vite.config.ts keeps it out of the build. khroma's package.json names no licence; its LICENSE file is MIT. */
const LEFT_OUT = new Set(['elkjs']);
const KNOWN = { khroma: 'MIT', duck: 'BSD-2-Clause' };

function add(name, from) {
	if (LEFT_OUT.has(name)) return;
	const key = find(name, from);
	if (!key || seen.has(key)) return;
	const p = lock[key];
	const file = join(root, key, 'package.json');
	const own = existsSync(file) ? json(file) : {};
	const license = KNOWN[name] ?? p.license ?? (typeof own.license === 'object' ? own.license.type : own.license) ?? own.licenses?.map((l) => l.type).join(' OR ') ?? 'see the package';
	seen.set(key, { name, version: p.version ?? own.version, license });
	for (const d of Object.keys(p.dependencies ?? {})) add(d, key);
}
for (const d of Object.keys(pkg.dependencies)) add(d, '');
for (const d of ['svelte', '@sveltejs/kit', '@phosphor-icons/core']) {
	const p = lock[`node_modules/${d}`];
	seen.set(d, { name: d, version: p.version, license: p.license });
}
const shells = { electron: '../apps/desktop', '@capacitor/android': '../apps/android', '@capacitor/filesystem': '../apps/android', '@capacitor/share': '../apps/android' };
for (const [d, dir] of Object.entries(shells)) {
	const p = json(join(root, dir, 'package-lock.json')).packages[`node_modules/${d}`];
	seen.set(d, { name: d, version: p.version, license: p.license });
}
// Served with the app but not npm packages.
const MODELS = {
	'Helsinki-NLP/opus-mt-en-ar': 'Apache-2.0',
	'Helsinki-NLP/opus-mt-ar-en': 'Apache-2.0',
	'Xenova/modnet': 'Apache-2.0',
	'ZhengPeng7/BiRefNet_lite': 'MIT',
	'CoderViking/realesr-general-x4v3-onnx': 'BSD-3-Clause'
};
for (const [name, license] of Object.entries(MODELS)) seen.set(name, { name, version: '', license });

// The helper programs the desktop app can download (apps/desktop/packs.json).
for (const p of Object.values(JSON.parse(readFileSync(join(root, '../apps/desktop/packs.json'), 'utf8')))) seen.set(p.name, { name: p.name, version: p.version, license: p.licence });

const byName = new Map([...seen.values()].map((p) => [p.name, p]));
const list = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
writeFileSync(join(root, 'src/lib/licenses.json'), JSON.stringify(list, null, '\t') + '\n');
const kinds = {};
for (const p of list) kinds[p.license] = (kinds[p.license] ?? 0) + 1;
console.log(`licenses: ${list.length} packages`, kinds);
