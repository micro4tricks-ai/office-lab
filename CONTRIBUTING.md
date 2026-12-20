# Contributing · المساهمة

Thank you for helping. This is a free, open-source app for office files that works offline.

## Ways to help
- **Report a problem or suggest an idea** — open an [issue](https://github.com/micro4tricks-ai/office-lab/issues/new/choose). Say what you expected, what happened, your device, its system (Windows, Linux or Android) and the app version.
- **Fix something small** (a typo, a wrong translation, a broken link) — send a pull request directly.
- **Bigger changes** — open an issue first so we can agree on the direction before you spend time on it.

## Before you send a pull request
1. Fork the repository and create a branch from `main`.
2. From `web/` run `npm install`, then `npm run check` and `npm run test:unit` and make sure both pass.
3. Keep the change focused: one fix or feature per pull request, with a short description of *why*.
4. Arabic and English must stay in step: if you change a text in one language, change it in the other.
5. Every tool is registered in `web/src/lib/registry/tools.ts`, and every UI string goes in both `web/src/lib/i18n/ar.json` and `en.json`.

## Language rules
- Arabic text in the product is **Modern Standard Arabic (الفصحى)**, not a dialect.
- Keep the layout correct in both directions (RTL and LTR).

## Privacy
These projects are free, with no ads and no tracking. Please don't add analytics, trackers or third-party scripts.

## Security
Please don't report vulnerabilities in a public issue. See [SECURITY.md](SECURITY.md).

---

<div dir="rtl">

## المساهمة

شكراً لمساعدتك. هذه برنامج مجاني ومفتوح المصدر لملفات المكاتب يعمل دون إنترنت.

### طرق المساعدة
- **الإبلاغ عن مشكلة أو اقتراح فكرة:** افتح [Issue](https://github.com/micro4tricks-ai/office-lab/issues/new/choose) واذكر ما توقعته وما حدث فعلاً، ونوع جهازك ونظامه وإصدار البرنامج.
- **إصلاح أمر صغير** (خطأ إملائي أو ترجمة غير دقيقة أو رابط معطّل): أرسل Pull Request مباشرة.
- **التغييرات الكبيرة:** افتح Issue أولاً لنتفق على الاتجاه قبل أن تبذل جهداً فيها.

### قبل إرسال Pull Request
1. انسخ المستودع (Fork) وأنشئ فرعاً من `main`.
2. من داخل `web/` شغّل `npm install` ثم `npm run check` و`npm run test:unit` وتأكد أنهما ينجحان.
3. اجعل التغيير مركّزاً: إصلاح واحد أو ميزة واحدة في كل طلب، مع وصف موجز لسببه.
4. حافظ على تطابق العربية والإنجليزية: إذا غيّرت نصاً بإحدى اللغتين فغيّره في الأخرى.
٥. كل أداة تُسجَّل في `web/src/lib/registry/tools.ts`، وكل نص في الواجهة يُضاف في ملفي `ar.json` و`en.json` معاً.

### قواعد اللغة
- النص العربي في المنتج بالفصحى، وليس بالعامية.
- تأكد من سلامة الواجهة في الاتجاهين (من اليمين إلى اليسار وبالعكس).

### الخصوصية
هذه المشاريع مجانية بلا إعلانات ولا تتبّع. من فضلك لا تضف أدوات تحليل أو تتبّع أو سكربتات من أطراف خارجية.

### الأمان
لا تُبلغ عن الثغرات في Issue علني؛ راجع [SECURITY.md](SECURITY.md).

</div>
