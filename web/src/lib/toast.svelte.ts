/** One short message at the bottom of the window ("Saved in …"), gone after a few seconds. */
export const toast = $state<{ text: string }>({ text: '' });
let timer: ReturnType<typeof setTimeout> | undefined;

export function say(text: string) {
	toast.text = text;
	clearTimeout(timer);
	timer = setTimeout(() => (toast.text = ''), 4500);
}
