// One number for every app: node scripts/set-version.mjs 1.2.3
// Writes it into web/, apps/desktop/ and apps/android/ (package.json and the lock file's own entry).
// The release is then made by pushing the tag v1.2.3 (docs/RELEASE-GUIDE.md).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const version = process.argv[2] ?? '';
if (!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version)) {
	console.error('usage: node scripts/set-version.mjs 1.2.3');
	process.exit(2);
}
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const dir of ['web', 'apps/desktop', 'apps/android']) {
	for (const file of ['package.json', 'package-lock.json']) {
		const path = join(root, dir, file);
		const text = readFileSync(path, 'utf8');
		const json = JSON.parse(text);
		const before = json.version;
		json.version = version;
		if (file === 'package-lock.json' && json.packages?.['']) json.packages[''].version = version;
		// Keep the file's own indentation, so the change is the number alone.
		const indent = /^(\s+)"/m.exec(text)?.[1] ?? '\t';
		writeFileSync(path, JSON.stringify(json, null, indent) + (text.endsWith('\n') ? '\n' : ''));
		console.log(`${dir}/${file}: ${before} → ${version}`);
	}
}
