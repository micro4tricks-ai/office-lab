// Scanner fixtures, step 1: node make_page.mjs <folder> (Chromium shapes the Arabic). Step 2: make_photos.py
import { chromium } from 'playwright';
const letter = `<!doctype html><html dir="rtl"><body style="margin:0;background:#fff;font:27px/1.9 Arial,Tahoma;color:#1c1c1c;box-sizing:border-box;width:1240px;height:1754px;padding:90px 100px">
<div style="display:flex;justify-content:space-between;border-bottom:4px solid #0f6e66;padding-bottom:18px"><b style="font-size:36px;color:#0f6e66">شركة النور للصيانة</b><span dir="ltr">2026 / 12 / 20</span></div>
<h2 style="text-align:center">تقرير صيانة دورية</h2>
<p>السادة شركة الأمل للتجارة، تحية طيبة وبعد،</p>
<p>تم الانتهاء من أعمال الصيانة الدورية لوحدات التكييف في المبنى الإداري، وشملت الأعمال تنظيف الفلاتر وفحص الضواغط واستبدال قطعة غيار واحدة في الوحدة الثالثة.</p>
<table style="width:100%;border-collapse:collapse;text-align:center" border="1" cellpadding="10"><tr style="background:#e3f0ee"><th>البند</th><th>الكمية</th><th>السعر</th></tr><tr><td>تنظيف الفلاتر</td><td>12</td><td>1200</td></tr><tr><td>فحص الضواغط</td><td>4</td><td>2400</td></tr><tr><td>قطعة غيار</td><td>1</td><td>1150</td></tr></table>
<p>إجمالي قيمة الأعمال 4750 جنيه شاملة الضريبة.</p>
<p dir="ltr" style="text-align:left">The next maintenance visit is planned for March 2027. Please keep this report with the equipment file.</p>
<p>وتفضلوا بقبول فائق الاحترام،</p><p style="text-align:left">مدير إدارة الصيانة</p>
<div style="width:190px;height:190px;border:8px double #2a4fb5;border-radius:50%;color:#2a4fb5;display:grid;place-items:center;text-align:center;transform:rotate(-12deg);font-weight:700">معتمد<br>APPROVED</div></body></html>`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1240, height: 1754 } });
await p.setContent(letter);
await p.screenshot({ path: `${process.argv[2]}/page.png` });
await b.close();
