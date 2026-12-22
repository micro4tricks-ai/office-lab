// How long a tool takes to open from Home: until its header is on screen, and what is asked for meanwhile.
import { launch, timed } from './app.mjs';
const a = await launch({ width: 1366, height: 768 });
const p = a.page;
for (const id of ['merge-pdf', 'compress-pdf', 'sign-pdf', 'ocr-image', 'vat-calculator']) {
	await a.go('ar/');
	await p.locator('.shelves[style]').waitFor();
	await p.waitForLoadState('networkidle');
	const asked = [];
	const note = (r) => asked.push(r.url().replace('app://office-lab', '').slice(0, 60));
	p.on('request', note);
	const [head] = await timed(async () => {
		await p.locator(`.shelves a.tool[href*="/${id}/"]`).first().click();
		await p.locator('.thead').waitFor();
	});
	const [idle] = await timed(() => p.waitForLoadState('networkidle'));
	p.off('request', note);
	console.log(id, 'header ms', head, 'then idle ms', idle, 'requests', asked.length, asked.slice(0, 8).join(' '));
}
await a.close();
