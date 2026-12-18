import { describe, expect, it } from 'vitest';
import { haystack, matches, normalize } from '../../src/lib/search-text';
import { homeTools } from '../../src/lib/site-config';

const all = homeTools();
const find = (q: string) => all.filter((e) => matches(haystack(e), q)).map((e) => e.id);

describe('tool search (roadmap Stage 1.6)', () => {
	it('ignores diacritics, tatweel and alef / ya / ta-marbuta spellings', () => {
		expect(normalize('إضافة')).toBe(normalize('اضافه'));
		expect(normalize('آلة')).toBe(normalize('اله'));
		expect(normalize('مُستَنَد')).toBe('مستند');
		expect(normalize('علـــى')).toBe(normalize('علي'));
		expect(normalize('ٱلملف')).toBe('الملف');
	});

	it('finds tools by their Arabic or English name, whatever the page language', () => {
		expect(find('دمج')).toContain('merge-pdf');
		expect(find('merge')).toContain('merge-pdf');
		expect(find('ضغط الصور')).toContain('compress-image');
		expect(find('اضافه صوره')).toContain('edit-pdf'); // إ without hamza, ة written as ه
		expect(find('PDF word')).toContain('pdf-to-word');
	});

	it('finds tools by words of their description', () => {
		const e = all.find((x) => x.id === 'merge-pdf')!;
		const word = e.en.desc.split(' ').find((w) => w.length > 5)!;
		expect(find(word)).toContain('merge-pdf');
	});

	it('needs every word, and an empty query shows everything', () => {
		expect(find('')).toHaveLength(all.length);
		expect(find('merge zzzz')).toEqual([]);
	});
});
