/** The person's choices, kept on this device (localStorage). */
export type Theme = 'light' | 'dark' | 'system';

const read = (key: string) => {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
};
const write = (key: string, value: string | null) => {
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, value);
	} catch {}
};

export const settings = $state<{ theme: Theme; dark: boolean; keepFiles: boolean }>({ theme: 'system', dark: false, keepFiles: true });

/** Reads the saved choices; called once when the shell appears. */
export function loadSettings() {
	const theme = read('theme');
	settings.theme = theme === 'light' || theme === 'dark' ? theme : 'system';
	settings.keepFiles = read('keep-files') !== '0';
	const system = matchMedia('(prefers-color-scheme: dark)');
	const apply = () => {
		settings.dark = settings.theme === 'system' ? system.matches : settings.theme === 'dark';
	};
	apply();
	system.addEventListener('change', apply);
	if (settings.theme !== 'system') document.documentElement.dataset.theme = settings.theme;
}

export function setTheme(theme: Theme) {
	settings.theme = theme;
	settings.dark = theme === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : theme === 'dark';
	if (theme === 'system') delete document.documentElement.dataset.theme;
	else document.documentElement.dataset.theme = theme;
	write('theme', theme === 'system' ? null : theme);
}

export function setKeepFiles(on: boolean) {
	settings.keepFiles = on;
	write('keep-files', on ? null : '0');
}

/** The language the app opens with next time (routes/+page.svelte). */
export const rememberLang = (lang: string) => write('lang', lang);
