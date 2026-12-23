/// <reference types="vitest/config" />
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// '/office-lab' on GitHub Pages, '' on the VPS.
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

// APP=1 makes the copy that goes inside the desktop and Android apps: its own folder, served from
// the root, no service worker (all files are already on the device), and no server.
const app = process.env.APP === '1';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter({ fallback: '404.html', ...(app && { pages: 'build-app', assets: 'build-app' }) }),
			serviceWorker: { register: !app },
			paths: { base },
			// The program's page is linked from the website only; the apps' build must still find it.
			prerender: { entries: ['*', '/ar/download/', '/en/download/'] },
			// Small stylesheets go inline: a tool page linked ~16 of them, which delayed the first paint.
			inlineStyleThreshold: 8192
		})
	],
	// Phones keep old WebViews (no Map.getOrInsertComputed etc.): the apps carry pdf.js's own build for them.
	resolve: {
		alias: [
			// Mermaid's optional ELK layout is EPL-2.0, which can't be combined with the AGPL; its own layout is used.
			{ find: /^elkjs\/lib\/.*$/, replacement: fileURLToPath(new URL('./src/lib/markdown/no-elk.ts', import.meta.url)) },
			...(app
			? [
					{ find: 'pdfjs-dist/build/pdf.worker.mjs', replacement: 'pdfjs-dist/legacy/build/pdf.worker.mjs' },
					{ find: /^pdfjs-dist$/, replacement: 'pdfjs-dist/legacy/build/pdf.mjs' }
				]
			: [])
		]
	},
	// Workers code-split their lazy codecs, which needs ES-module workers.
	worker: { format: 'es' },
	// The WASM codecs load their .wasm via import.meta.url; pre-bundling would break that in dev.
	optimizeDeps: {
		exclude: ['@jsquash/avif', '@jsquash/jpeg', '@jsquash/jxl', '@jsquash/oxipng', '@jsquash/png', '@jsquash/webp']
	},
	define: {
		__APP__: JSON.stringify(app),
		// Empty = no server: server tools show the "server version" badge.
		__API_URL__: JSON.stringify(process.env.PUBLIC_API_URL ?? ''),
		// Origin for canonical links, sitemap and og:image (e.g. https://micro4tricks-ai.github.io).
		__SITE_ORIGIN__: JSON.stringify(process.env.PUBLIC_SITE_ORIGIN ?? ''),
		// The base path as a plain string ($app/paths has no `base` in Kit 3, and SSR paths are relative).
		__BASE_PATH__: JSON.stringify(base)
	},
	test: {
		include: ['tests/unit/**/*.test.ts']
	}
});
