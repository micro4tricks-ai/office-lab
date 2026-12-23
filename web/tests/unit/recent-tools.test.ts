import { describe, expect, it } from 'vitest';
import { recentLine } from '../../src/lib/recent-tools';

describe("Home's recently used line", () => {
	const common = ['merge-pdf', 'split-pdf', 'compress-pdf', 'sign-pdf'];
	it('puts the person’s own tools first and fills with the common ones, none twice', () => {
		expect(recentLine(['sign-pdf', 'ocr-image'], common, () => true, 5)).toEqual(['sign-pdf', 'ocr-image', 'merge-pdf', 'split-pdf', 'compress-pdf']);
	});
	it('skips what this device cannot run or no longer has', () => {
		expect(recentLine(['word-to-pdf', 'gone-tool', 'merge-pdf'], common, (id) => common.includes(id), 3)).toEqual(['merge-pdf', 'split-pdf', 'compress-pdf']);
	});
});
