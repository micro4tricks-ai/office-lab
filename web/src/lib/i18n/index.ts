import ar from './ar.json';
import en from './en.json';
import type { Lang } from '../registry/types';

export type Key = keyof typeof ar;
const dict: Record<Lang, Record<Key, string>> = { ar, en };

/** Translate `key`, filling `{name}` placeholders from `vars`. */
export function t(lang: Lang, key: Key, vars: Record<string, string | number> = {}) {
	return dict[lang][key].replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? ''));
}

/** "10 minutes" / «10 دقائق», with Arabic's number agreement (دقيقة، دقيقتين، 3–10 دقائق، 11+ دقيقة). */
export function minutes(lang: Lang, n: number) {
	if (lang === 'en') return n === 1 ? '1 minute' : `${n} minutes`;
	if (n === 1) return 'دقيقة واحدة';
	if (n === 2) return 'دقيقتين';
	return n >= 3 && n <= 10 ? `${n} دقائق` : `${n} دقيقة`;
}

export const isLang = (s: string | undefined): s is Lang => s === 'ar' || s === 'en';

/** Byte count → "12.3 KB" digits as in the rest of the interface. */
export function formatSize(lang: Lang, bytes: number) {
	const units = lang === 'ar' ? ['بايت', 'كيلوبايت', 'ميجابايت', 'جيجابايت'] : ['B', 'KB', 'MB', 'GB'];
	let i = 0;
	let n = bytes;
	while (n >= 1024 && i < units.length - 1) {
		n /= 1024;
		i++;
	}
	const num = new Intl.NumberFormat('en', {
		maximumFractionDigits: i === 0 ? 0 : 1
	}).format(n);
	return `${num} ${units[i]}`;
}

/** "3 pages" / «3 صفحات», with Arabic's number agreement. */
export function pageCount(lang: Lang, n: number) {
	if (lang === 'en') return n === 1 ? '1 page' : `${n} pages`;
	if (n === 1) return 'صفحة واحدة';
	if (n === 2) return 'صفحتان';
	return n % 100 >= 3 && n % 100 <= 10 ? `${n} صفحات` : `${n} صفحة`;
}
