/** Runs one program at a time in a job's folder, with a time limit, and stops it when asked. */
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { ToolError } from './error.mjs';

const WIN = process.platform === 'win32';
let running = null;
let stopped = 0;

function kill(p) {
	if (WIN) return void spawn(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe'), ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
	try {
		process.kill(-p.pid, 'SIGKILL'); // the whole group: these programs start helpers
	} catch {
		p.kill('SIGKILL');
	}
}

/** Stops the program at work; the jobs that were waiting (they remember an older number) do not start. */
export function cancel() {
	stopped++;
	if (running) kill(running);
}
export const stops = () => stopped;

/** → [exit code, the last part of what it said] */
export function run(job, exe, args, env = {}, seconds = job.seconds) {
	if (job.stop !== stopped) throw new ToolError('cancelled');
	return new Promise((done, fail) => {
		const p = spawn(exe, args, { cwd: job.dir, windowsHide: true, detached: !WIN, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
		running = p;
		let said = '';
		const hear = (d) => (said = (said + d).slice(-20_000));
		p.stdout.on('data', hear);
		p.stderr.on('data', hear);
		let late = false;
		const alarm = setTimeout(() => {
			late = true;
			kill(p);
		}, seconds * 1000);
		const over = () => {
			clearTimeout(alarm);
			running = null;
		};
		p.on('error', (e) => (over(), fail(new ToolError('unknown', e.message))));
		p.on('close', (code) => {
			over();
			if (late) fail(new ToolError('timeout'));
			else if (job.stop !== stopped) fail(new ToolError('cancelled'));
			else done([code, said]);
		});
	});
}
