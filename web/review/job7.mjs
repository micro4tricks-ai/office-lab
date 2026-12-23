import { writeFileSync } from 'node:fs'; import { join } from 'node:path';
import { launch, shots } from './app.mjs';
const Q = ['دمج','ضم ملفات','تجميع','لزق','تصغير','صغر حجم','تقليل الحجم','تخفيف','وورد','ورد','اكسل','اكسيل','بي دي اف','بدف','pdf to word','تحويل pdf الى word','تحويل الصور لبي دي اف','صورة الى pdf','امضاء','إمضا','ختم','توقيع','سكانر','اسكانر','مسح ضوئي','تصوير ورق','تصوير مستند','تحويل صورة لنص','استخراج الكتابة','نسخ النص','قفل','باسورد','كلمة سر','رقم سري','فك الحماية','شيل الباسورد','قص','تقطيع','فصل الصفحات','تدوير','لف','قلب','ترجمة','فاتورة','تفقيط','ضريبة','خلفية','شيل الخلفية','ازاله الخلفيه','تفريغ','كومبرس','compres','merg','دمح','ظغط','تحوبل','صوره','هوية','بطاقة','طباعة','زيب','رار','فيديو','mp3','واتس','ترقيم','علامة مائية','لوجو','شعار','ابيض واسود','jpg','جي بي جي','تكبير','وضوح','تعديل','كتابة على pdf','حذف صفحة','مسح صفحة','اضافة صفحة','باركود','كيو ار','تاريخ هجري','عقد','سيرة ذاتية','cv','powerpoint','بوربوينت','عرض تقديمي','كتاب','صوت','تسجيل','مقاس','a4','حجم الصورة','ابعاد','ايفون','heic','سكرين شوت','لقطة شاشة'];
const a = await launch({ width: 1366, height: 768 });
const p = a.page; const out = [];
for (const q of Q) {
	await p.locator('#q').fill(q);
	await p.waitForTimeout(60);
	const r = await p.evaluate(() => ({ hits: [...document.querySelectorAll('.hits .hit strong')].map((x) => x.textContent), near: document.querySelectorAll('.results .tool').length, none: !!document.querySelector('.empty') }));
	out.push({ q, ...r });
}
await p.locator('#q').fill('سكانر'); await p.waitForTimeout(200); await a.shot('j7-search-scanner');
await p.locator('#q').fill('تحويل'); await p.waitForTimeout(200); await a.shot('j7-search-convert');
await a.close();
writeFileSync(join(shots, 'search-queries.json'), JSON.stringify(out, null, 1));
const none = out.filter((x) => x.none).map((x) => x.q);
console.log('queries', out.length, 'nothing found', none.length, none.join(' | '));
for (const x of out.filter((x) => !x.none)) console.log(x.q, '→', x.hits.slice(0, 3).join('، ') || '(no name match)', `+${x.near}`);
