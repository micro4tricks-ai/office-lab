import type { Handle } from '@sveltejs/kit/hooks';
import { IS_APP } from '#lib/platform/index.ts';

/**
 * In the apps no web server can add this as a header, so the page carries it. The same rules as
 * deploy/Caddyfile: everything comes from the app itself, nothing can be sent elsewhere.
 */
const CSP = [
	"default-src 'self'",
	"script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:",
	"style-src 'self' 'unsafe-inline'",
	"img-src 'self' data: blob:",
	"font-src 'self' data:",
	"connect-src 'self' data: blob:",
	"worker-src 'self' blob:",
	"frame-src 'self' blob: data:",
	"media-src 'self' blob:",
	"object-src 'none'",
	"base-uri 'self'",
	"form-action 'self'"
].join('; ');
const meta = IS_APP ? `<meta http-equiv="Content-Security-Policy" content="${CSP}" />` : '';

// Prerender time: put the right lang/dir on <html> so RTL is correct before JS runs.
export const handle: Handle = ({ event, resolve }) => {
	const lang = event.params.lang === 'en' ? 'en' : 'ar';
	return resolve(event, {
		transformPageChunk: ({ html }) =>
			html
				.replace('%lang%', lang)
				.replace('%dir%', lang === 'ar' ? 'rtl' : 'ltr')
				.replace('<head>', () => `<head>${meta}`)
	});
};
