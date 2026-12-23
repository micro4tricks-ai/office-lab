import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { openCv } from '../scan-cv';
import { findPage, refine, SURE } from '../../src/lib/scan/detect';
import { iou, type Quad } from '../../src/lib/scan/geometry';

/**
 * Measures the page finder on real phone video: SmartDoc 2015 challenge 1 (CC BY 4.0, not in the
 * repository). Prepare it with scripts/scan-bench.py, then SMARTDOC=<folder> npx vitest run scan-bench
 */
const dir = process.env.SMARTDOC ?? '';

test.skipIf(!dir || !existsSync(join(dir, 'list.json')))('SmartDoc: how often and how well the page is found', { timeout: 900_000 }, async () => {
	const cv = await openCv();
	const list = JSON.parse(readFileSync(join(dir, 'list.json'), 'utf8')) as { file: string; bg: string; w: number; h: number; quad: Quad }[];
	const by: Record<string, { n: number; good: number; sure: number; wrong: number; iou: number; ms: number }> = {};
	const misses: string[] = [];
	for (const it of list) {
		const rgba = cv.matFromArray(it.h, it.w, cv.CV_8UC4, []);
		rgba.data.set(readFileSync(join(dir, it.file)));
		const t = performance.now();
		const found = findPage(cv, rgba, Number(process.env.SEARCH) || undefined);
		const ms = performance.now() - t;
		const quad = found && refine(cv, rgba, found.quad);
		rgba.delete();
		const o = quad ? iou(quad, it.quad) : 0;
		const sure = !!found && found.score >= SURE;
		for (const k of [it.bg, 'all']) {
			const r = (by[k] ??= { n: 0, good: 0, sure: 0, wrong: 0, iou: 0, ms: 0 });
			r.n++;
			r.good += o > 0.9 ? 1 : 0;
			r.sure += sure ? 1 : 0;
			r.wrong += sure && o <= 0.9 ? 1 : 0;
			r.iou += o;
			r.ms += ms;
		}
		if (o <= 0.9) misses.push(`${it.file} iou ${o.toFixed(2)} score ${found?.score.toFixed(2)}`);
	}
	const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(1)}%`;
	for (const [k, r] of Object.entries(by))
		console.log(`${k.padEnd(14)} n=${r.n} found well ${pct(r.good, r.n)} | sure ${pct(r.sure, r.n)}, of those wrong ${pct(r.wrong, r.sure || 1)} | mean overlap ${(r.iou / r.n).toFixed(3)} | ${(r.ms / r.n).toFixed(0)} ms`);
	if (process.env.MISSES) console.log(misses.join('\n'));
	expect(by.all.good / by.all.n).toBeGreaterThan(0.8);
});
