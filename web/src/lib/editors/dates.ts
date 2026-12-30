import type { Lang } from '../registry/types';

/** The ways a date can be written on a page. Arabic and English are both offered whatever the app's language is. */
const WAYS: { id: string; locale: string; options: Intl.DateTimeFormatOptions }[] = [
	{ id: 'ar', locale: 'ar-EG-u-nu-arab', options: { day: 'numeric', month: 'long', year: 'numeric' } },
	{ id: 'ar-latn', locale: 'ar-EG-u-nu-latn', options: { day: 'numeric', month: 'long', year: 'numeric' } },
	{ id: 'en', locale: 'en-GB', options: { day: 'numeric', month: 'long', year: 'numeric' } },
	{ id: 'digits', locale: 'en-GB', options: { day: '2-digit', month: '2-digit', year: 'numeric' } },
	{ id: 'hijri', locale: 'ar-SA-u-ca-islamic-umalqura-nu-arab', options: { day: 'numeric', month: 'long', year: 'numeric' } }
];

/** A day as an <input type="date"> gives it, on this device's calendar (not UTC). */
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The day written in each way; the app's own language comes first. */
export function dateTexts(day: string, lang: Lang): { id: string; text: string }[] {
	const date = new Date(`${day}T12:00:00`);
	if (Number.isNaN(date.getTime())) return [];
	const all = WAYS.map(({ id, locale, options }) => ({
		id,
		// Direction marks would be measured as text when the date is drawn.
		text: new Intl.DateTimeFormat(locale, options).format(date).replace(/[\u200e\u200f\u061c]/g, '')
	}));
	return lang === 'ar' ? all : [...all.filter((d) => d.id === 'en' || d.id === 'digits'), ...all.filter((d) => d.id !== 'en' && d.id !== 'digits')];
}
