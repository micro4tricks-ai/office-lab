// Job 7: every word of the review's list, plus fifteen of the tester's own, typed into Home's search.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, out, say } from './lib.mjs';
const list = JSON.parse(readFileSync(join(out, '..', 'search-queries.json'), 'utf8')).map((x) => x.q);
const mine = ['اضغط ملف', 'تصغير بي دي اف', 'ورد الى بي دي اف', 'جواز سفر', 'ايصال', 'تحويل الصور الى pdf', 'مسح', 'سكنر', 'توقيع الكتروني', 'pdf مدمج', 'excel', 'scan', 'sign pdf', 'compres pdf', 'mege pdf', 'word', 'screenshot', 'صوره الي بي دي اف', 'فك ضغط', 'طابعة', 'ملفاتي', 'الاعدادات', 'هاتف', 'تصوير', 'ocr', 'خط اليد', 'photo to text', 'reduce size', 'unlock', 'rotate'];
const a = await launch({ width: 1366, height: 768 });
const p = a.page; const res = [];
for (const q of [...list, ...mine]) {
	await p.locator('#q').fill(q);
	await p.waitForTimeout(120);
	res.push({ q, own: mine.includes(q), ...(await p.evaluate(() => ({ pages: [...document.querySelectorAll('[data-testid=found-page] strong')].map((x) => x.textContent), hits: [...document.querySelectorAll('.hits .hit:not([data-testid]) strong')].map((x) => x.textContent), near: [...document.querySelectorAll('.results .tool .tname, .results .tool')].slice(0, 4).map((x) => x.textContent.trim()), nearN: document.querySelectorAll('.results [data-tool]').length, none: !!document.querySelector('.empty'), emptyText: document.querySelector('.empty')?.innerText.replace(/\n+/g, ' | ').slice(0, 160) }))) });
}
await p.locator('#q').fill('qqqzzz'); await p.waitForTimeout(300); await a.shot('j7-nothing'); say('nothing-found screen:', await a.text('.empty'));
await p.locator('#q').fill('سكانر'); await p.waitForTimeout(300); await a.shot('j7-scanner');
await p.locator('#q').fill('لف'); await p.waitForTimeout(300); await a.shot('j7-lf');
await a.close();
writeFileSync(join(out, 'search-results.json'), JSON.stringify(res, null, 1));
const none = res.filter((x) => x.none);
say('queries', res.length, 'review list', list.length, 'nothing found in review list:', none.filter((x) => !x.own).map((x) => x.q).join(' | ') || '(none)');
say('nothing found in my own:', none.filter((x) => x.own).map((x) => x.q).join(' | ') || '(none)');
for (const x of res) say(x.own ? '*' : ' ', x.q, '→', x.none ? 'NOTHING' : [...x.pages.map((s) => `[${s}]`), ...x.hits.slice(0, 4)].join('، ') || `(only near: ${x.near.join('، ')})`, `hits ${x.hits.length} near ${x.nearN}`);
