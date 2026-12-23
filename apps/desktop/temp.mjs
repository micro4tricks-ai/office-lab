/** The app's temporary folders. Their names carry the number of the program that made them. */
import { readdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PREFIX = 'office-lab-job-';
export const jobFolder = () => mkdtemp(join(tmpdir(), `${PREFIX}${process.pid}-`));

const alive = (pid) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch (e) {
		return e.code === 'EPERM';
	}
};
/** Folders a crash left behind: nobody's files stay there. Those of an app that is running are not touched. */
export async function sweep() {
	for (const n of readdirSync(tmpdir())) {
		const pid = new RegExp(`^${PREFIX}(\\d+)-`).exec(n)?.[1];
		if (pid && !alive(Number(pid))) await rm(join(tmpdir(), n), { recursive: true, force: true }).catch(() => {});
	}
}
