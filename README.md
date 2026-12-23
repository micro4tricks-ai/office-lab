# روزمة · Rozma

<div dir="rtl">

**روزمة** برنامج مجاني ومفتوح المصدر لملفات المكاتب: PDF والصور والمستندات والجداول والصوت والفيديو.
تعمل على جهازك **دون إنترنت ودون حساب**، ولا ترفع ملفاتك إلى أي مكان. بلا إعلانات وبلا ميزات مدفوعة.

**ويندوز · لينكس · أندرويد (هاتف وتابلت)**

> **الحالة: قيد التطوير، ولا توجد نسخة للتنزيل بعد.** النسخ التجريبية فتحت واختُبرت على ويندوز 11 وUbuntu 24.04 ومحاكي أندرويد 16. عند صدور أول نسخة ستجدها في صفحة [Releases](https://github.com/micro4tricks-ai/office-lab/releases).

| النسخة التجريبية على ويندوز | على أندرويد |
|---|---|
| <img src="docs/screenshots/app-windows.png" width="620" alt="النسخة التجريبية على ويندوز"> | <img src="docs/screenshots/app-android.png" width="190" alt="النسخة التجريبية على أندرويد"> |

### ما الذي يعمل الآن في النسخة التجريبية

- **ماسح ضوئي بالكاميرا:** صوّر الأوراق بالهاتف واحفظها ملف PDF.
- **PDF:** دمج، وتقسيم، وترتيب، وتوقيع، وتعبئة نماذج، وضغط، وحماية بكلمة مرور، وإخفاء معلومات، وتحويل إلى صور.
- **OCR** بالعربية والإنجليزية للصور وملفات PDF الممسوحة، والبيانات اللازمة داخل البرنامج.
- **الصور:** تحويل (ومنها HEIC)، وضغط، وتغيير الحجم، وعلامة مائية، وحذف بيانات الموقع.
- **الجداول والمستندات:** Excel وCSV وJSON وWord وMarkdown، ودمج الجداول وتنظيفها.
- **الصوت والفيديو:** MP4 وMP3، وضغط، وقص، وتدوير، وتحويل إلى GIF.
- **أدوات مكتبية:** التفقيط، والتاريخ الهجري، وحاسبة ضريبة بأي نسبة، وQR، وباركود، ومحادثة واتساب إلى PDF.

### خطة العمل

- [x] المرحلة 0: الفحص والتجربة على المنصات الثلاث ([النتيجة وجدول الأدوات الـ114](docs/APPS-STAGE-0.md))
- [x] المرحلة 1: تصميم جديد للبرنامج
- [x] المرحلة 2: ماسح ضوئي بالكاميرا ينتج PDF
- [x] المرحلة 3: برنامج ويندوز ولينكس، ومنه تحويل Word وExcel وPowerPoint والكتب دون إنترنت ببرامج مساعدة تُنزَّل من داخله، وفتح الملفات والمجلدات كاملة، والقائمة عند النقر بالزر الأيمن، وعدة نوافذ، ونقل صور الهاتف برمز QR، وتنزيل نماذج الذكاء الاصطناعي، والتحديث من داخل البرنامج بعد إذنك. جُرّب التثبيت والعمل دون إنترنت والتحديث والإزالة على أجهزة نظيفة.
- [ ] المرحلة 4: تطبيق أندرويد
- [ ] المرحلة 5: الإصدار الأول

التفاصيل في [خطة البرامج](office-lab-apps-roadmap.md).

وجدت مشكلة أو لديك فكرة؟ [افتح بلاغًا](https://github.com/micro4tricks-ai/office-lab/issues/new/choose).

</div>

---

**Rozma** is a free, open-source app for everyday office files: PDF, images, documents, spreadsheets, audio and video.
It runs on your own device, **offline and without an account**, and never uploads your files. No ads, nothing to buy.

**Windows · Linux · Android (phone and tablet)**

> **Status: in development, nothing to download yet.** Trial builds run on Windows 11, Ubuntu 24.04 and an Android 16 emulator. The first release will appear under [Releases](https://github.com/micro4tricks-ai/office-lab/releases).

### What already works in the trial builds

- **Camera scanner:** photograph paper with your phone and save it as a PDF.
- **PDF:** merge, split, organize, sign, fill forms, compress, protect, redact, turn into images.
- **OCR** in Arabic and English for photos and scanned PDFs, with the language data included.
- **Images:** convert (HEIC too), compress, resize, watermark, remove location data.
- **Spreadsheets and documents:** Excel, CSV, JSON, Word, Markdown; merge and clean tables.
- **Audio and video:** MP4, MP3, compress, trim, rotate, GIF.
- **Office helpers:** amounts in Arabic words, Hijri dates, a tax calculator for any rate, QR codes, barcodes, WhatsApp chat to PDF.

Done: the Windows and Linux programs with offline Word, Excel, PowerPoint and ebook conversion (helper programs and AI models downloaded from inside the app, whole folders, right-click actions, several windows, phone photos to the PC by QR, updates that ask first); install, offline use, update and uninstall were checked on clean machines. Next: the Android app, then the first release. See the [apps roadmap](office-lab-apps-roadmap.md) and the [stage 0 report with all 114 tools](docs/APPS-STAGE-0.md) (Arabic).

### Build from source

Needs Node.js 24. The Android app also needs JDK 21 and the Android SDK.

```bash
# The shared interface and tools
cd web
npm ci
APP=1 npm run build        # → web/build-app

# Windows or Linux
cd ../apps/desktop
npm ci
npm start                  # run it
npm run dist               # installers in apps/desktop/dist

# Android (trial APK)
cd ../android
npm ci
npm run sync
cd android && ./gradlew assembleDebug
```

In PowerShell, set the variable first: `$env:APP = '1'`.

Tests:

```bash
cd web
npm run check                                          # types
npx vitest run                                         # unit tests
npx playwright test -c playwright.apps.config.ts       # every on-device tool, inside the desktop app
```

### Layout

| Path | What |
|---|---|
| `apps/desktop/` | Windows and Linux app (Electron) |
| `apps/android/` | Android app (Capacitor) |
| `web/` | The interface and the on-device tools, shared by all apps (SvelteKit) |
| `server/`, `deploy/` | An earlier server version. Not developed further; its conversion code is the base for the desktop engines |
| `docs/` | Reports, progress log, supported formats |

### License

[AGPL-3.0](LICENSE).
