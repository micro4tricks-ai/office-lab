import { describe, expect, it } from 'vitest';
import { homeTools } from '../../src/lib/site-config';
import { kindOf, suggest } from '../../src/lib/suggest';

const all = homeTools();
const file = (name: string, type = '') => new File([new Uint8Array([1])], name, { type });
const ids = (files: File[], server: string[] = [], camera = false) =>
	suggest(files, all, { serverTools: new Set(server), camera }).map((e) => e.id);

describe('suggestions for given files (roadmap Stage 2.2)', () => {
	it('one PDF: compress, split, sign, (to Word with a server), OCR first', () => {
		const pdf = [file('report.pdf', 'application/pdf')];
		expect(ids(pdf).slice(0, 4)).toEqual(['compress-pdf', 'split-pdf', 'sign-pdf', 'ocr-pdf']);
		expect(ids(pdf, ['pdf-to-word']).slice(0, 5)).toEqual(['compress-pdf', 'split-pdf', 'sign-pdf', 'pdf-to-word', 'ocr-pdf']);
		expect(ids(pdf)).not.toContain('merge-pdf'); // needs two files or more
		expect(ids(pdf)).not.toContain('pdf-to-word'); // server tool, no server here
	});

	it('several PDFs: merge first; editors that take one file are left out', () => {
		const two = [file('a.pdf', 'application/pdf'), file('b.pdf', 'application/pdf')];
		expect(ids(two)[0]).toBe('merge-pdf');
		expect(ids(two)).not.toContain('sign-pdf');
	});

	it('several images: images to PDF first', () => {
		const imgs = [file('1.jpg', 'image/jpeg'), file('2.png', 'image/png')];
		expect(ids(imgs)[0]).toBe('image-to-pdf');
	});

	it('Excel: to PDF (with a server), to CSV, clean data', () => {
		const xlsx = [file('sales.xlsx')];
		expect(ids(xlsx, ['excel-to-pdf']).slice(0, 3)).toEqual(['excel-to-pdf', 'excel-to-csv', 'clean-data']);
		expect(ids(xlsx)[0]).toBe('excel-to-csv');
	});

	it('a mixed set gets only tools that take every file', () => {
		const mixed = [file('a.pdf', 'application/pdf'), file('b.jpg', 'image/jpeg')];
		const got = ids(mixed);
		expect(got).not.toContain('merge-pdf');
		expect(got).not.toContain('compress-image');
		for (const id of got) {
			const e = all.find((x) => x.id === id)!;
			expect(mixed.every((f) => e.accepts.includes('*') || e.accepts.includes(f.name.split('.').pop()!) || e.accepts.includes(f.type))).toBe(true);
		}
	});

	it('a camera photo: scan to PDF, then extract text', () => {
		expect(ids([file('photo.jpg', 'image/jpeg')], [], true).slice(0, 2)).toEqual(['image-to-pdf', 'ocr-image']);
	});

	it('knows unknown types', () => {
		expect(kindOf(file('data.xyz'))).toBe('other');
		expect(kindOf(file('scan', 'image/png'))).toBe('image');
		expect(ids([file('data.xyz')]).every((id) => all.find((x) => x.id === id)!.accepts.includes('*'))).toBe(true);
	});
});
