// Home on a 360x800 phone-sized window: the eight job cards, opening a job, back, all tools, search inside a job, a file given on Home.
import { launch, fx, say } from './lib.mjs';
const a = await launch({ width: 360, height: 800 });
const p = a.page;
const vis = (sel) => p.locator(sel).evaluateAll((e) => e.filter((x) => { const r = x.getBoundingClientRect(); return r.width && r.height; }).length);
const state = async (label) => { await p.waitForTimeout(500); say(`[${label}] jobs visible ${await vis('.job')}, tiles visible ${await vis('.shelves [data-tool]')}, viewhead "${(await p.locator('.viewhead h2').innerText().catch(() => '')).trim()}", q="${await p.locator('#q').inputValue()}", scrollTop ${await p.evaluate(() => Math.round(document.querySelector('.main')?.scrollTop ?? scrollY))}, sideways ${await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)}`); };
const jobs = await p.locator('.job').evaluateAll((e) => e.map((x) => { const r = x.getBoundingClientRect(); return { id: x.dataset.job, text: x.innerText.replace(/\n+/g, ' | '), w: Math.round(r.width), h: Math.round(r.height), fan: x.querySelectorAll('.fan > *').length, clippedText: [...x.querySelectorAll('strong, span, small, p')].some((s) => s.scrollWidth > s.clientWidth + 1 || s.scrollHeight > s.clientHeight + 2) }; }));
say('JOB CARDS', jobs.length); for (const j of jobs) say('  ', JSON.stringify(j));
await p.evaluate(() => document.querySelector('.main')?.scrollTo(0, 99999)); await p.waitForTimeout(400); await a.shot('phone-home-bottom');
say('bottom of Home:', (await a.text('.recentline')).slice(0, 300), '|', await a.text('.allrow'));
say('recent line tools:', await p.locator('.rtool').evaluateAll((e) => e.map((x) => x.dataset.tool)));
await p.evaluate(() => document.querySelector('.main')?.scrollTo(0, 0));
// each job: what is inside
for (const j of jobs) {
	await p.locator(`.job[data-job="${j.id}"]`).click(); await p.waitForTimeout(450);
	const tools = await p.locator('.shelves [data-tool]').evaluateAll((e) => e.filter((x) => x.getBoundingClientRect().width).map((x) => x.dataset.tool));
	const off = await p.locator('.shelves [data-tool].pc, .shelves [data-tool][aria-disabled=true]').count();
	say(`job ${j.id}: head "${(await p.locator('.viewhead h2').innerText().catch(() => '(no head)')).trim()}" tools ${tools.length} twice ${tools.filter((t, i) => tools.indexOf(t) !== i)} groups ${await p.locator('.shelf').evaluateAll((e) => e.filter((x) => x.getBoundingClientRect().width).map((x) => x.dataset.g))} url ${p.url().replace('app://office-lab', '')} scrollTop ${await p.evaluate(() => Math.round(document.querySelector('.main')?.scrollTop ?? scrollY))}`);
	if (j.id === jobs[0].id) { await a.shot('phone-job-open'); say('   first job tools:', tools.join(' ')); }
	await p.goBack(); await p.waitForTimeout(400);
	if (!(await vis('.job'))) { say('   BACK DID NOT RETURN TO THE JOBS; url', p.url()); await a.go('ar/'); await p.waitForTimeout(600); }
}
// open a job, scroll down, open a tool, come back: where am I?
await p.locator('.job').nth(1).click(); await p.waitForTimeout(400); await state('in job 2');
const first = p.locator('.shelves [data-tool]').first(); const toolId = await first.getAttribute('data-tool'); await first.click(); await p.locator('.thead').waitFor(); await p.waitForTimeout(400);
say('opened', toolId, p.url()); await a.shot('phone-tool-open');
say('bottom bar hidden inside a task:', !(await vis('.bottom a')));
await p.goBack(); await state('after back from the tool (expected: still inside job 2)');
await p.goBack(); await state('after a second back (expected: the eight jobs)');
// all tools
await p.evaluate(() => document.querySelector('.main')?.scrollTo(0, 99999)); await p.getByTestId('all-tools').click(); await state('all tools'); await a.shot('phone-all-tools');
say('all tools: tabs visible', await vis('.tab'), 'groups', await p.locator('.shelf').evaluateAll((e) => e.filter((x) => x.getBoundingClientRect().width).map((x) => x.dataset.g + ':' + x.dataset.n)));
await p.goBack(); await state('back from all tools');
// search from inside a job
await p.locator('.job').nth(0).click(); await p.waitForTimeout(400);
await p.locator('#q').fill('توقيع'); await state('search typed inside job 1'); await a.shot('phone-search-in-job');
say('search results inside a job: hits', await p.locator('.hits .hit strong').allInnerTexts());
await p.locator('#q').fill(''); await state('search cleared (expected: the job again, or the jobs)');
await p.goBack().catch(() => {}); await state('back after the search');
await a.go('ar/'); await p.waitForTimeout(600);
// a file given on Home
for (const [label, files] of [['pdf', [fx('pdf/text3.pdf')]], ['jpg', [fx('images/photo.jpg')]], ['docx', [fx('doc/report.docx')]], ['3 pdf', [fx('pdf/text3.pdf'), fx('pdf/photo.pdf'), fx('pdf/form.pdf')]], ['pdf+jpg', [fx('pdf/text3.pdf'), fx('images/photo.jpg')]], ['unknown .xyz', [{ name: 'ملف.xyz', mimeType: 'application/octet-stream', buffer: Buffer.from('abc') }]], ['heic', [fx('images/photo.heic')]]]) {
	await p.getByTestId('home-file-input').setInputFiles(files); await p.waitForTimeout(700);
	say(`file on Home (${label}):`, (await a.text('.suggest')).slice(0, 160), '| suggested:', await p.locator('.sugs [data-tool]').evaluateAll((e) => e.map((x) => x.dataset.tool).slice(0, 8)), '| jobs still shown', await vis('.job'), 'shelves tiles', await vis('.shelves [data-tool]'));
	if (label === 'pdf') { await a.shot('phone-file-pdf'); }
	if (label === 'docx') await a.shot('phone-file-docx');
	if (label === '3 pdf') { await p.locator('.sugs [data-tool]').first().click(); await p.waitForTimeout(1500); say('   picked the first suggestion →', p.url().replace('app://office-lab', ''), '| files carried:', (await a.text('.filebar')).slice(0, 80)); await a.shot('phone-file-carried'); await a.go('ar/'); await p.waitForTimeout(600); }
	else await p.locator('.sfile .iconbtn').click().catch(() => {});
}
// touch targets
say('targets under 48px on Home:', await p.locator('.home button, .home a, .bottom a').evaluateAll((e) => e.filter((x) => { const r = x.getBoundingClientRect(); return r.width && r.height && (r.width < 47.5 || r.height < 47.5) && r.top < innerHeight; }).map((x) => (x.getAttribute('aria-label') || x.textContent.trim()).slice(0, 20) + ' ' + Math.round(x.getBoundingClientRect().width) + 'x' + Math.round(x.getBoundingClientRect().height))));
say('bottom bar labels:', await p.locator('.bottom a').evaluateAll((e) => e.map((x) => { const s = x.querySelector('span:last-child') ?? x; const lh = parseFloat(getComputedStyle(s).lineHeight) || 16; return s.textContent.trim() + ' lines≈' + Math.round(s.getBoundingClientRect().height / lh); })));
say('LOG', a.log.slice(0, 6));
await a.close();
