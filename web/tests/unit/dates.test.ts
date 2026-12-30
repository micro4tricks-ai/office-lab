import { expect, test } from 'vitest';
import { dateTexts, dayOf } from '../../src/lib/editors/dates';

test('a date is offered in Arabic, English, digits and Hijri, whatever the language', () => {
	const ar = Object.fromEntries(dateTexts('2026-12-30', 'ar').map((d) => [d.id, d.text]));
	expect(ar).toMatchObject({ ar: '٣٠ ديسمبر ٢٠٢٦', 'ar-latn': '30 ديسمبر 2026', en: '30 December 2026', digits: '30/12/2026' });
	expect(ar.hijri).toMatch(/رجب ١٤٤٨/);
	expect(dateTexts('2026-12-30', 'ar')[0].id).toBe('ar');
	expect(dateTexts('2026-12-30', 'en')[0].id).toBe('en');
	expect(dateTexts('2026-12-30', 'en')).toHaveLength(5);
});

test('an empty date field offers nothing; the day is the local one', () => {
	expect(dateTexts('', 'ar')).toEqual([]);
	expect(dayOf(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
});
