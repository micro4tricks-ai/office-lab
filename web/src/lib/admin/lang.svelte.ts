import type { Lang } from '../registry/types';

/** The dashboard's language: the visitor's last choice on the site (localStorage 'lang'), else Arabic. */
export const adminLang = $state<{ lang: Lang }>({ lang: 'ar' });

export function initAdminLang() {
	try {
		if (localStorage.getItem('lang') === 'en') adminLang.lang = 'en';
	} catch {
		/* storage blocked */
	}
}

export function setAdminLang(lang: Lang) {
	adminLang.lang = lang;
	try {
		localStorage.setItem('lang', lang);
	} catch {
		/* storage blocked */
	}
}
