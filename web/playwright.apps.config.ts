import { defineConfig } from 'playwright/test';

/**
 * The website's tests, run inside the desktop app (default) or the Android app
 * (APP_SHELL=android). See tests/apps/fixtures.ts.
 */
const android = process.env.APP_SHELL === 'android';

export default defineConfig({
	testDir: 'tests',
	testMatch: ['apps/*.spec.ts', 'e2e/*.spec.ts'],
	// Not in the apps: the server, its dashboard, and the website's install/offline/share support, pages without scripts.
	testIgnore: ['e2e/server.spec.ts', 'e2e/admin.spec.ts', 'e2e/pwa.spec.ts', 'e2e/first-paint.spec.ts'],
	// axe opens a helper tab, which an app's window can't do; the website run covers these pages.
	// The "without WebGPU" check is about browsers that lack it (apps/shell.spec.ts covers both cases).
	grepInvert: /a11y|accessibility|without WebGPU/,
	tsconfig: 'tests/apps/tsconfig.json',
	// The specs skip slow checks outside the project called 'desktop'.
	projects: [{ name: 'desktop', use: { isMobile: android } }],
	fullyParallel: true,
	workers: android ? 1 : 3,
	retries: 0,
	timeout: android ? 120_000 : 60_000,
	reporter: [['list'], ['json', { outputFile: `app-results/${process.env.APP_NAME ?? 'desktop'}.json` }]]
});
