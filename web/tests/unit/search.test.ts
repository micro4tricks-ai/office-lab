import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { haystack, matches, normalize, pageEntry, search, toolEntry } from '../../src/lib/search-text';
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

	// What people really type (docs/QUALITY-REVIEW.md, job 7): everyday words, words written as heard, typing slips.
	describe('everyday words', () => {
		const entries = new Map(all.map((e) => [e.id, toolEntry(e)]));
		const pages = ['scan', 'files', 'pipelines', 'settings'].map((id) => ({ id, entry: pageEntry(id, id) }));
		const items = [...pages, ...all.map((e) => ({ id: e.id, entry: entries.get(e.id)! }))];
		const first = (q: string) => {
			const r = search(items, (x) => x.entry, q);
			return [...r.named, ...r.near].map((x) => x.id);
		};
		it.each([
			['سكانر', 'scan'], ['اسكانر', 'scan'], ['مسح ضوئي', 'scan'], ['تصوير ورق', 'scan'], ['هوية', 'scan'],
			['ضم ملفات', 'merge-pdf'], ['لزق', 'merge-pdf'], ['دمح', 'merge-pdf'], ['merg', 'merge-pdf'],
			['تقليل الحجم', 'compress-pdf'], ['ظغط', 'compress-pdf'], ['كومبرس', 'compress-pdf'], ['تصغير', 'compress-image'],
			['تحويل pdf الى word', 'pdf-to-word'], ['بي دي اف', 'merge-pdf'], ['وورد', 'word-to-pdf'], ['اكسيل', 'excel-to-pdf'], ['بوربوينت', 'powerpoint-to-pdf'],
			['تحويل الصور لبي دي اف', 'image-to-pdf'], ['تحويل صورة لنص', 'ocr-image'], ['استخراج الكتابة', 'ocr-image'],
			['امضاء', 'sign-pdf'], ['ختم', 'sign-pdf'], ['باسورد', 'protect-pdf'], ['رقم سري', 'protect-pdf'], ['شيل الباسورد', 'unlock-pdf'], ['فك الحماية', 'unlock-pdf'],
			['حذف صفحة', 'delete-pdf-pages'], ['زيب', 'create-zip'], ['كيو ار', 'qr-code'], ['شيل الخلفية', 'remove-background'], ['لوجو', 'watermark-pdf'], ['سكرين شوت', 'url-to-image'],
			// Found missing or wrong by the independent check (part 3).
			['سكنر', 'scan'], ['جواز سفر', 'scan'], ['مسح', 'scan'], ['توقيع الكتروني', 'sign-pdf'], ['صورة الى pdf', 'image-to-pdf'], ['صوره الي بي دي اف', 'image-to-pdf']
		])('«%s» finds %s', (q, id) => expect(first(q)).toContain(id));

		it('a short word is not found inside longer ones', () => {
			expect(first('لف')).not.toContain('merge-pdf'); // «ملف» is in every description
			expect(first('لف')).toContain('rotate-pdf');
		});
		it('typing slips are forgiven only when nothing else was found', () => {
			expect(first('تدوير')).not.toContain('scan'); // one letter from «تصوير»
			expect(first('دمج')).toEqual(expect.arrayContaining(['merge-pdf', 'merge-excel']));
		});
		it('every one of the 99 words tried in the review finds something', () => {
			const list = (JSON.parse(readFileSync(new URL('../../../docs/quality-review/search-queries.json', import.meta.url), 'utf8')) as { q: string }[]).map((x) => x.q);
			expect(list.filter((q) => !first(q).length)).toEqual([]);
		});
	});
});
