import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The admin dashboard against the server version (roadmap Stage 3 B):
 *   E2E_URL=http://localhost/ E2E_ADMIN_PASSWORD=… npx playwright test admin.spec.ts --workers=1
 * (one worker: logins from one address are checked one at a time, and 5 wrong ones in 15 min lock it)
 * (stack started with ADMIN_PASSWORD_HASH for that password and COOKIE_SECURE=0 on plain http).
 * Skipped on the GitHub Pages build and when no admin password is given.
 */
const PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? '';

test.describe('admin dashboard', () => {
	test.describe.configure({ mode: 'serial', timeout: 120_000 });

	test.beforeEach(async ({ request }) => {
		const r = await request.get('api/admin/session').catch(() => null);
		test.skip(!r?.ok() || !(await r.json()).enabled || !PASSWORD, 'no dashboard here');
	});

	async function signIn(page: Page) {
		await page.goto('admin/login/');
		await page.getByLabel(/كلمة المرور|Password/).fill(PASSWORD);
		await page.getByRole('button', { name: /دخول|Sign in/ }).click();
		await expect(page).toHaveURL(/\/admin\/$/);
		await expect(page.getByRole('tablist')).toBeVisible();
	}

	test('/admin is unreachable without login, and a wrong password is refused', async ({ page, request }) => {
		const raw = await request.get('admin/', { maxRedirects: 0 });
		expect(raw.status()).toBe(302);
		expect(raw.headers()['location']).toContain('/admin/login/');
		const api = await request.get('api/admin/stats', { maxRedirects: 0 });
		expect(api.status()).toBe(401);
		await page.goto('admin/');
		await expect(page).toHaveURL(/\/admin\/login\/$/);
		await page.getByLabel(/كلمة المرور|Password/).fill('wrong password!');
		await page.getByRole('button', { name: /دخول|Sign in/ }).click();
		await expect(page.getByRole('alert')).toBeVisible();
	});

	test('Arabic and RTL by default, English on request; every tab opens; no a11y violations', async ({ page }) => {
		await signIn(page);
		await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
		for (const tab of await page.getByRole('tab').all()) {
			await tab.click();
			await expect(page.getByRole('tabpanel')).toBeVisible();
		}
		const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
		expect(axe.violations.map((v) => v.id)).toEqual([]);
		await page.getByRole('button', { name: 'English' }).click();
		await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
		await expect(page.getByRole('tab', { name: 'Tools' })).toBeVisible();
	});

	test('disabling a tool removes it from the homepage without a rebuild', async ({ page }, info) => {
		// It changes the live settings: one project only, so desktop and phone runs can't collide.
		test.skip(info.project.name !== 'desktop', 'changes shared server state');
		await signIn(page);
		await page.getByRole('button', { name: 'English' }).click();
		await page.getByRole('tab', { name: 'Tools' }).click();
		await page.getByRole('button', { name: 'Back to the original settings' }).click();
		await page.getByPlaceholder('Find a tool').fill('merge-pdf');
		const row = page.locator('[data-row="merge-pdf"]');
		await row.getByLabel('On').uncheck();
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();

		await page.goto('en/');
		await expect(page.getByRole('link', { name: 'Split PDF' }).first()).toBeVisible();
		await expect(page.getByRole('link', { name: 'Merge PDF' })).toHaveCount(0);
		await page.goto('en/merge-pdf/'); // the URL still works, and says the tool is off
		await expect(page.getByRole('note')).toContainText('switched off');

		await page.goto('admin/');
		await page.getByRole('tab', { name: 'Tools' }).click();
		await page.getByRole('button', { name: 'Back to the original settings' }).click();
		await page.goto('en/');
		await expect(page.getByRole('link', { name: 'Merge PDF' }).first()).toBeVisible();
	});

	test('banner, statistics, health and the error log', async ({ page }, info) => {
		// It changes the live settings: one project only, so desktop and phone runs can't collide.
		test.skip(info.project.name !== 'desktop', 'changes shared server state');
		await signIn(page);
		await page.getByRole('button', { name: 'English' }).click();
		await page.getByRole('tab', { name: 'Settings' }).click();
		const banner = page.getByRole('group', { name: 'Announcement banner' });
		await banner.getByLabel('Show').check();
		await banner.getByLabel('Arabic text').fill('صيانة الليلة');
		await banner.getByLabel('English text').fill('Maintenance tonight');
		await page.getByRole('button', { name: 'Save' }).first().click();
		await expect(page.getByRole('status').filter({ hasText: 'Saved' }).first()).toBeVisible(); // before leaving the page
		await page.goto('en/');
		await expect(page.getByRole('region', { name: 'Announcement' })).toContainText('Maintenance tonight');

		// A search with no result and a device run are counted.
		await page.getByRole('searchbox').fill('qwertyzz tool');
		await page.waitForTimeout(2500);
		await page.goto('admin/');
		await page.getByRole('tab', { name: 'Statistics' }).click();
		await expect(page.getByText('qwertyzz tool')).toBeVisible();
		await page.getByRole('tab', { name: 'Server health' }).click();
		await page.getByRole('button', { name: 'Clean now' }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Deleted' })).toBeVisible();
		await page.getByRole('tab', { name: 'Error log' }).click();
		await expect(page.getByRole('tabpanel')).toBeVisible();

		await page.getByRole('tab', { name: 'Settings' }).click();
		await banner.getByLabel('Show').uncheck();
		await page.getByRole('button', { name: 'Save' }).first().click();
		await expect(page.getByRole('status').filter({ hasText: 'Saved' }).first()).toBeVisible();
	});
});
