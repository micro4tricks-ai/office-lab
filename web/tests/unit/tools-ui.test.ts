import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { arrange, columns } from '../../src/lib/pack';
import { overflow } from '../../src/lib/recent.svelte';
import { nameFreely } from '../../src/lib/platform';
import { tools } from '../../src/lib/registry/tools';
import { actionOf, GROUPS, MOST_USED, TABS } from '../../src/lib/tools-ui';

const listed = GROUPS.flatMap((g) => g.tools);

test('every tool is in exactly one Home group, with short names, a colour and an icon', () => {
	expect(listed.map((t) => t.id).sort()).toEqual(tools.map((t) => t.id).sort());
	for (const t of listed) {
		expect(t.ar && t.en && t.hue, t.id).toBeTruthy();
		expect(existsSync(`static/tool-icons/${t.id}.svg`), t.id).toBe(true);
		expect(actionOf(t.id, 'ar').length, t.id).toBeGreaterThan(2);
	}
	for (const m of MOST_USED) expect(listed.some((t) => t.id === m.id), m.id).toBe(true);
	for (const g of GROUPS) expect(TABS.some((c) => c.id === g.category), g.id).toBe(true);
});

test('shelves fill their rows and keep every group', () => {
	const shelves = GROUPS.map((g) => ({ n: g.tools.length, filler: ['pdf-safe', 'ocr', 'files', 'ebook', 'data-fmt'].includes(g.id) }));
	for (const cols of [2, 4, 8, 12, 18, 25]) {
		const placed = arrange(shelves, cols);
		expect(placed.map((p) => p.index).sort((a, b) => a - b)).toEqual(shelves.map((_, i) => i));
		let used = 0;
		for (const p of placed) {
			used += p.span;
			expect(used).toBeLessThanOrEqual(cols);
			if (used === cols) used = 0;
		}
		expect(used).toBe(0);
	}
});

test('My files: the oldest go when there are too many or too much', () => {
	const list = [5, 4, 3, 2, 1].map((id) => ({ id, size: 10 }));
	expect(overflow(list, 3, 1000)).toEqual([2, 1]);
	expect(overflow(list, 10, 25)).toEqual([3, 2, 1]);
	expect(overflow(list, 10, 1000)).toEqual([]);
});

test('saving on Android never replaces a file', async () => {
	const there = new Set(['a.pdf', 'a (2).pdf', 'list']);
	const taken = async (n: string) => there.has(n);
	const ok = async () => {};
	expect(await nameFreely('b.pdf', taken, ok)).toBe('b.pdf');
	expect(await nameFreely('a.pdf', taken, ok)).toBe('a (3).pdf');
	expect(await nameFreely('list', taken, ok)).toBe('list (2)');
	// Android: a name that looks free but belongs to another app's file is refused.
	const refuse = async (n: string) => {
		if (n !== 'b (3).pdf') throw new Error('EPERM');
	};
	expect(await nameFreely('b.pdf', taken, refuse)).toBe('b (3).pdf');
	await expect(nameFreely('b.pdf', taken, async () => Promise.reject(new Error('full')))).rejects.toThrow('full');
});

test('columns: a scrollbar does not push one tool onto its own row', () => {
	expect(columns(1140, 95)).toBe(12);
	expect(columns(1110, 95)).toBe(12);
	expect(columns(970, 95)).toBe(10);
	expect(columns(660, 82)).toBe(8);
	expect(columns(630, 82)).toBe(8);
	expect(columns(336, 80)).toBe(4);
	expect(columns(1750, 95)).toBe(18);
});
