// Copies web/build-app (APP=1 build) into www/ without the AI models, then into the Android project.
// WITH_MODELS=1 keeps them: only for the test app, so translation and background removal can run.
import { execSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, '../../web/build-app');
const models = process.env.WITH_MODELS === '1';

rmSync(join(here, 'www'), { recursive: true, force: true });
cpSync(site, join(here, 'www'), {
	recursive: true,
	filter: (src) => {
		const path = relative(site, src).replaceAll('\\', '/');
		if (path === 'admin' || (path === 'models' && !models)) return false;
		return !/^_app\/immutable\/.*ort-wasm/.test(path); // unused second copy of the ONNX runtime
	}
});
execSync('npx cap sync android', { cwd: here, stdio: 'inherit' });
// The list of downloadable AI models, the same one the desktop app uses.
cpSync(join(here, '../desktop/models.json'), join(here, 'android/app/src/main/assets/models.json'));
