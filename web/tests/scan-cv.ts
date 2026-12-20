import { createRequire } from 'node:module';

/** OpenCV in Node, for the unit tests (the app loads the same file in its scanner worker). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cv: any;
export async function openCv() {
	if (cv) return cv;
	const m = createRequire(import.meta.url)('@techstark/opencv-js');
	if (m instanceof Promise) cv = await m;
	else {
		cv = m;
		if (!m.Mat) await new Promise<void>((r) => (m.onRuntimeInitialized = () => r()));
	}
	return cv;
}
