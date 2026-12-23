/**
 * Writes SHA256SUMS.txt for a release's files and signs it (SHA256SUMS.txt.sig), so the apps can
 * tell a release of ours from anything else (update.mjs holds the public key).
 *   node sign-release.mjs <folder> <file> [<file>…]
 * The private key comes from UPDATE_SIGNING_KEY (the PEM text, as a GitHub Actions secret) or from
 * the file named in UPDATE_SIGNING_KEY_FILE. It is never written into the repository.
 */
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [folder, ...files] = process.argv.slice(2);
const pem = process.env.UPDATE_SIGNING_KEY || (process.env.UPDATE_SIGNING_KEY_FILE && readFileSync(process.env.UPDATE_SIGNING_KEY_FILE, 'utf8'));
if (!folder || !files.length || !pem) {
	console.error('usage: UPDATE_SIGNING_KEY=… node sign-release.mjs <folder> <file>…');
	process.exit(2);
}
const list = files.map((f) => `${createHash('sha256').update(readFileSync(join(folder, f))).digest('hex')}  ${basename(f)}\n`).join('');
writeFileSync(join(folder, 'SHA256SUMS.txt'), list);
writeFileSync(join(folder, 'SHA256SUMS.txt.sig'), sign(null, Buffer.from(list), createPrivateKey(pem)).toString('base64') + '\n');
console.log(list);
