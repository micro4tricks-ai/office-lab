// After the changes: Home at the roadmap sizes, into docs/quality-review/after/.
// node review/after.mjs [WxH ...]
import { launch } from './app.mjs';

const SIZES = [[1366, 768], [360, 800], [1280, 800], [1920, 1080], [800, 360], [768, 1024]];
const only = process.argv.slice(2);
for (const [w, h] of SIZES) {
	if (only.length && !only.includes(`${w}x${h}`)) continue;
	const a = await launch({ width: w, height: h });
	const facts = await a.page.evaluate(() => ({
		size: [innerWidth, innerHeight],
		sideways: document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('.main,.page')].some((x) => x.scrollWidth > x.clientWidth + 1),
		focus: document.activeElement?.id || document.activeElement?.tagName,
		firstGroups: [...document.querySelectorAll('.shelves > .shelf')].filter((s) => s.getBoundingClientRect().height && s.getBoundingClientRect().top < innerHeight).sort((x, y) => x.style.order - y.style.order).map((s) => s.dataset.g),
		recent: [...document.querySelectorAll('.rtool')].filter((r) => r.getBoundingClientRect().top < (document.querySelector('.rline')?.getBoundingClientRect().bottom ?? 0)).length
	}));
	console.log(`${w}x${h}`, JSON.stringify(facts), a.log.slice(0, 3));
	await a.shot(`after/home-ar-${w}x${h}`);
	if (w < 600) {
		await a.page.locator('[data-job="pages"]').click();
		await a.page.waitForTimeout(500);
		await a.shot(`after/home-ar-${w}x${h}-job`);
		await a.page.goBack();
		await a.page.waitForTimeout(300);
		await a.page.getByTestId('all-tools').click();
		await a.page.waitForTimeout(500);
		await a.shot(`after/home-ar-${w}x${h}-all`);
	}
	await a.close();
}
