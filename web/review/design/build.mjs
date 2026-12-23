// Writes the six mock-up pages (a-/b- home, tool, scan) next to this file. Run from web/: node review/design/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, '../..');
const ui = JSON.parse(fs.readFileSync(path.join(web, 'src/lib/ui-icons.json'), 'utf8'));
const tu = JSON.parse(fs.readFileSync(path.join(web, 'src/lib/tools-ui.json'), 'utf8'));
const MARK = fs.readFileSync(path.join(web, 'src/lib/logo.ts'), 'utf8');
const logoPaths = [...MARK.matchAll(/'(<path[^']+)'|`(<path[^`]+)`/g)].map((m) => (m[1] ?? m[2]).replace('${TEAL}', '#0f6e66')).join('');

const T = {};
const G = {};
for (const g of tu.groups) {
	G[g.id] = g;
	for (const t of g.tools) T[t.id] = t;
}
const MU = Object.fromEntries(tu.mostUsed.map((m) => [m.id, m.ar]));

const I = (name, w = 'regular') => {
	const b = ui[`${name}:${w}`];
	if (!b) throw new Error('no icon ' + name + ':' + w);
	return `<svg class="ui" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">${b}</svg>`;
};
const tile = (id, size = '') => {
	if (!T[id]) throw new Error('no tool ' + id);
	return `<span class="tile hue-${T[id].hue} ${size}"><img src="../../static/tool-icons/${id}.svg" alt="" width="48" height="48"></span>`;
};
const tool = (id, { label, cls = '', pc = false } = {}) =>
	`<a class="tool ${cls} ${pc ? 'pc' : ''}">${tile(id)}<span class="tname">${label ?? T[id].ar}</span>${pc ? `<span class="pcmark">${I('desktop', 'fill')}</span>` : ''}</a>`;
const logo = `<span class="logo"><svg class="ui" viewBox="0 0 256 256" aria-hidden="true">${logoPaths}</svg></span>`;
const num = (s) => `<span class="num">${s}</span>`;

/* ---------- drawn pages ---------- */
let gid = 0;
const LOOK = {
	original: { p: '#e6decd', ink: '#5f594c', line: '#a49c8a', head: '#4f7c75', stamp: '#5c6ba3', tint: '#d9d0bc', shade: 1 },
	color: { p: '#ffffff', ink: '#222e38', line: '#9aa6b1', head: '#0f6e66', stamp: '#2c4fb3', tint: '#e6f1f0' },
	gray: { p: '#f2f2f2', ink: '#474747', line: '#a2a2a2', head: '#5c5c5c', stamp: '#707070', tint: '#e2e2e2' },
	bw: { p: '#ffffff', ink: '#000000', line: '#111111', head: '#000000', stamp: '#000000', tint: '#ffffff', bold: 1 },
	shadow: { p: '#fcfaf5', ink: '#36414b', line: '#a3abb3', head: '#1c776f', stamp: '#3d5cb8', tint: '#ebf2f0' }
};
/** A drawn A4 page: a maintenance report (v 0..4 vary the body) or a plain text page. */
function doc(look = 'color', v = 0, plain = false) {
	const L = LOOK[look];
	const h = L.bold ? 3.2 : 2.5;
	const R = 186;
	const X = 24;
	const rb = (y, w, c = L.line) => `<rect x="${R - w}" y="${y}" width="${w}" height="${h}" rx="1.2" fill="${c}"/>`; // Arabic line, flush right
	const lb = (y, w, c = L.line) => `<rect x="${X}" y="${y}" width="${w}" height="${h}" rx="1.2" fill="${c}"/>`; // Latin line, flush left
	const para = (y, ws, f = rb) => ws.map((w, i) => f(y + i * 8, w)).join('');
	let s = `<rect width="210" height="297" fill="${L.p}"/>`;
	if (plain) {
		s += `<text x="${X}" y="34" font-size="9" font-weight="600" fill="${L.head}" direction="ltr">Page 1</text>`;
		s += para(48, [162, 162, 150, 162, 96], lb) + para(98, [162, 158, 162, 162, 140, 60], lb) + para(156, [162, 162, 120], lb) + para(190, [162, 150, 162, 80], lb);
	} else {
		s += `<text x="${R}" y="30" font-size="8.5" font-weight="700" fill="${L.head}" direction="rtl" text-anchor="start">شركة النور للصيانة</text>`;
		s += `<text x="${X}" y="30" font-size="6.5" fill="${L.ink}" direction="ltr">2026 / 12 / 20</text>`;
		s += `<rect x="${X}" y="36" width="162" height="${L.bold ? 1.8 : 1.2}" fill="${L.head}"/>`;
		s += `<text x="105" y="56" font-size="10" font-weight="700" fill="${L.ink}" text-anchor="middle" direction="rtl">${['تقرير صيانة دورية', 'بيان الأعمال المنفذة', 'قطع الغيار المستخدمة', 'ملاحظات الفني', 'محضر الاستلام'][v % 5]}</text>`;
		const ty = [98, 86, 110, 150, 92][v % 5];
		const rows = [4, 6, 5, 3, 4][v % 5];
		s += para(70, v % 5 === 3 ? [162, 162, 150, 162, 158, 162, 162, 110] : v % 5 === 2 ? [162, 150, 162, 90] : v % 5 === 1 ? [140] : [162, 162, 118]);
		// table: 3 columns
		const tw = 162;
		const rh = 11;
		s += `<rect x="${X}" y="${ty}" width="${tw}" height="${rh}" fill="${L.tint}"/>`;
		for (let r = 0; r <= rows; r++) s += `<rect x="${X}" y="${ty + r * rh - 0.35}" width="${tw}" height="${L.bold ? 1 : 0.7}" fill="${L.ink}"/>`;
		for (const cx of [X, X + 40, X + 80, X + tw]) s += `<rect x="${cx - 0.35}" y="${ty}" width="${L.bold ? 1 : 0.7}" height="${rows * rh}" fill="${L.ink}"/>`;
		for (let r = 0; r < rows; r++) {
			const y = ty + r * rh + 4.2;
			const c = r === 0 ? L.ink : L.line;
			s += `<rect x="${X + 12}" y="${y}" width="16" height="${h}" rx="1.2" fill="${c}"/><rect x="${X + 54}" y="${y}" width="12" height="${h}" rx="1.2" fill="${c}"/><rect x="${R - 12 - [30, 46, 54, 38, 50, 42][r]}" y="${y}" width="${[30, 46, 54, 38, 50, 42][r]}" height="${h}" rx="1.2" fill="${c}"/>`;
		}
		const by = ty + rows * rh + 12;
		if (by < 200) {
			s += rb(by, 96, L.ink) + para(by + 14, [150, 70], lb) + rb(by + 36, 64);
			if (by < 170) s += para(by + 50, [162, 130]);
		}
		s += lb(228, 46);
		if (v % 5 !== 1 && v % 5 !== 2)
			s += `<g transform="rotate(-18 56 256)"><circle cx="56" cy="256" r="17" fill="none" stroke="${L.stamp}" stroke-width="${L.bold ? 2.6 : 1.8}"/><circle cx="56" cy="256" r="13" fill="none" stroke="${L.stamp}" stroke-width=".7"/><text x="56" y="258" font-size="5.2" font-weight="700" fill="${L.stamp}" text-anchor="middle" direction="ltr">APPROVED</text></g>`;
		s += `<text x="105" y="284" font-size="6" fill="${L.line}" text-anchor="middle" direction="ltr">${v + 1}</text>`;
	}
	if (L.shade) {
		const id = `sh${++gid}`;
		s += `<defs><linearGradient id="${id}" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#2a2010" stop-opacity=".34"/></linearGradient></defs><rect width="210" height="297" fill="url(#${id})"/>`;
	}
	return `<span class="paper"><svg viewBox="0 0 210 297" aria-hidden="true">${s}</svg></span>`;
}

/* ---------- shell ---------- */
const NAV = [
	['home', 'الرئيسية', 'house'],
	['scan', 'الماسح', 'scan'],
	['files', 'ملفاتي', 'folder-simple'],
	['chains', 'السلاسل', 'flow-arrow'],
	['settings', 'الإعدادات', 'gear-six']
];
const navItems = (on) => NAV.map(([k, ar, ic]) => `<a class="navi ${k === on ? 'on' : ''}"><span class="navic">${I(ic, k === on ? 'fill' : 'regular')}</span><span>${ar}</span></a>`).join('');
const shell = (title, body, { on = 'home', focus = false } = {}) => `<!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="../../node_modules/@fontsource-variable/readex-pro/index.css">
<link rel="stylesheet" href="../../src/lib/styles/tokens.css">
<link rel="stylesheet" href="../../src/lib/styles/global.css">
<link rel="stylesheet" href="../../src/lib/styles/components.css">
<link rel="stylesheet" href="mock.css">
</head>
<body>
<div class="app ${focus ? 'focus' : ''}">
<nav class="rail"><a class="brand">${logo}<span class="bname">روزمة</span></a><div class="nav">${navItems(on)}</div><button class="iconbtn themebtn" type="button">${I('moon')}</button></nav>
<main class="main">${body}</main>
<nav class="bottom">${navItems(on)}</nav>
</div>
</body>
</html>`;

/* ---------- shared pieces ---------- */
const RECENT = ['merge-pdf', 'compress-pdf', 'sign-pdf', 'pdf-to-word', 'word-to-pdf', 'image-to-pdf', 'ocr-image', 'compress-image'];
const recentName = (id) => MU[id] ?? T[id].ar;
const recentLine = `<section class="recent8"><h2 class="sh">المستخدمة مؤخرًا</h2><div class="rline">${RECENT.map((id) => `<a class="rtool">${tile(id)}<span>${recentName(id)}</span></a>`).join('')}</div></section>`;
const TABI = { all: 'squares-four', pdf: 'file-pdf', image: 'image', data: 'table', document: 'file-text', ocr: 'scan', office: 'briefcase', files: 'folder-simple', media: 'film-strip', ebook: 'book-open' };
const tabs = `<div class="tabswrap"><div class="tabs">${tu.categories.map((c, i) => `<button class="tab ${i ? '' : 'on'}" type="button">${I(TABI[c.id], i ? 'regular' : 'fill')}<span>${c.ar}</span></button>`).join('')}</div></div>`;
const search = (cls = '') => `<label class="search ${cls}">${I('magnifying-glass')}<input placeholder="ابحث عن أداة، مثل: دمج أو توقيع"><kbd>Ctrl K</kbd></label>`;
const brandMob = `<a class="brand mob">${logo}<span>روزمة</span></a>`;

/* ---------- A · Home ---------- */
const GONE = new Set(['compress-pdf-strong', 'ocr-pdf-server']); // look-alike pairs are one tile
const toolsOf = (gid) => G[gid].tools.filter((t) => !GONE.has(t.id));
const ORDER = ['pdf-to', 'pdf-from', 'pdf-pages', 'pdf-edit', 'pdf-safe', 'ocr', 'img-edit', 'img-conv', 'xl-conv', 'xl-tidy', 'docs', 'office', 'files', 'media', 'ebook', 'data-fmt'];
const shelf = (gid, list, extra = '') => `<section class="shelf card" style="grid-column:span ${list.length}"><h2 class="sh">${G[gid].ar}</h2>${extra}<div class="cells" style="--n:${list.length}">${list.map((t) => tool(t.id)).join('')}</div></section>`;
// desktop rows (every row ends flush), in the order of how common the job is
const ROWS = [['pdf-to', 'pdf-from'], ['pdf-pages'], ['pdf-edit'], ['pdf-safe', 'ocr', 'img-edit'], ['img-conv', 'xl-conv'], ['xl-tidy', 'office'], ['docs', 'files'], ['media', 'ebook'], ['data-fmt']];
const deskShelves = ROWS.map((r) => {
	const cols = r.reduce((n, g) => n + toolsOf(g).length, 0);
	return `<div class="shelves only-d" style="--cols:${Math.max(cols, 12)}">${r.map((g) => shelf(g, toolsOf(g))).join('')}</div>`;
}).join('');
// phone: tools a phone cannot run go to their own marked group at the end (as the app does today)
const phoneGroups = ORDER.map((g) => [g, toolsOf(g).filter((t) => !t.desktopOnly)]).filter(([, l]) => l.length);
const pcTools = ORDER.flatMap((g) => toolsOf(g).filter((t) => t.desktopOnly));
const phoneShelves = `<div class="shelves only-p" style="--cols:4">${phoneGroups.map(([g, l]) => shelf(g, l)).join('')}<section class="shelf card pcshelf" style="grid-column:1/-1"><h2 class="sh">متاحة في تطبيق الحاسوب</h2><p class="pcnote">${I('desktop')}<span>هذه الأدوات تحتاج إلى محرّكات لا تعمل على الهاتف. مكانها تطبيق روزمة على ويندوز ولينكس.</span></p><div class="cells">${pcTools.map((t) => tool(t.id, { pc: true })).join('')}</div></section></div>`;

const aHome = shell(
	'A · الرئيسية',
	`<div class="page home">
<div class="top">${brandMob}${search()}<button class="btn openbtn" type="button">${I('folder-open', 'fill')}<span>فتح ملف</span></button></div>
${tabs}
<div class="doors">
<button class="drop" type="button"><span class="dropart">${I('files')}</span><span class="droptx"><strong>اسحب ملفاتك إلى هنا</strong><span>نقترح عليك الأدوات المناسبة، وتبقى الملفات على جهازك.</span></span></button>
<a class="scandoor"><span class="dropart">${I('camera', 'fill')}</span><span class="droptx"><strong>امسح ورقة</strong><span class="only-p">الكاميرا تجد حدود الورقة وتخرج PDF</span><span class="only-d">بكاميرا الحاسوب، أو من صور، أو من هاتفك</span></span>${I('caret-left', 'bold')}</a>
</div>
${recentLine}
${deskShelves}
${phoneShelves}
</div>`
);

/* ---------- B · Home ---------- */
const JOBS = [
	['حوّل', '<span class="only-d">Word وExcel وPowerPoint وصور ↔ PDF</span><span class="only-p">ملفات Office والصور، من PDF وإليه</span>', ['word-to-pdf', 'pdf-to-word', 'excel-to-pdf', 'image-to-pdf']],
	['ادمج ورتّب', 'اجمع الملفات، قسّمها، ورتّب صفحاتها', ['merge-pdf', 'split-pdf', 'organize-pdf', 'rotate-pdf']],
	['اضغط وصغّر', 'حجم أصغر للبريد والرفع', ['compress-pdf', 'compress-image', 'resize-image', 'compress-video']],
	['وقّع واملأ', 'توقيع، تعبئة نموذج، إضافة نص', ['sign-pdf', 'fill-pdf-form', 'edit-pdf', 'pdf-page-numbers']],
	['استخرج النص', 'نص يُنسخ من ورقة ممسوحة أو صورة', ['ocr-pdf', 'ocr-image', 'pdf-to-text']],
	['احمِ وافتح', 'كلمة مرور، فتح ملف محمي، إخفاء معلومات', ['protect-pdf', 'unlock-pdf', 'redact-pdf']],
	['عدّل الصور', 'قص، إزالة الخلفية، تحويل الصيغة', ['crop-rotate-image', 'remove-background', 'convert-to-jpg', 'upscale-image']],
	['المزيد', 'جداول، صوت وفيديو، كتب، أدوات مكتبية', ['merge-excel', 'trim-media', 'ebook-convert', 'invoice-maker']]
];
const bHome = shell(
	'B · الرئيسية',
	`<div class="page home">
<div class="top">${brandMob}${search('xl')}</div>
<div class="bdoors">
<a class="door scan"><span class="dropart">${I('camera', 'fill')}</span><span class="droptx"><strong>امسح ورقة</strong><span class="only-d">الكاميرا تجد حدود الورقة وتخرج PDF، أو اختر صورًا من هاتفك</span><span class="only-p">الكاميرا تجد حدود الورقة وتخرج PDF</span></span>${I('caret-left', 'bold')}</a>
<a class="door open"><span class="dropart">${I('folder-open', 'fill')}</span><span class="droptx"><strong>افتح ملفًا</strong><span class="only-d">اسحبه إلى هنا أو اختره، ونقترح عليك الأدوات التي تقبله</span><span class="only-p">اختر ملفًا ونقترح عليك أدواته</span></span>${I('caret-left', 'bold')}</a>
</div>
<h2 class="ask">ماذا تريد أن تفعل؟</h2>
<div class="jobs">${JOBS.map(([v, line, ids]) => `<a class="job card"><strong>${v}</strong><small>${line}</small><span class="jfoot"><span class="fan">${ids.map((id) => tile(id)).join('')}</span>${I('caret-left', 'bold')}</span></a>`).join('')}</div>
${recentLine}
<div class="allrow"><button class="btn line" type="button">${I('squares-four')}<span>كل الأدوات (${num(114)})</span></button></div>
</div>`
);

/* ---------- tool result: merge ---------- */
const thead = `<header class="thead"><button class="iconbtn on-card" type="button">${I('arrow-right')}</button>${tile('merge-pdf')}<div class="ttx"><h1 class="h1">دمج ملفات PDF</h1><div class="tdesc">اجمع عدة ملفات PDF في ملف واحد بالترتيب الذي تريده.</div></div><span class="local">${I('shield-check', 'fill')}<span>على جهازك، دون إنترنت</span></span></header>`;
const nameField = (cls) => `<div class="field ${cls}"><span class="label">اسم الملف</span><div class="input"><input value="text3-merged" dir="ltr" style="text-align:right"><span class="unit" dir="ltr">.pdf</span></div></div>`;
const NEXT = ['organize-pdf', 'compress-pdf', 'pdf-page-numbers', 'sign-pdf', 'protect-pdf', 'watermark-pdf', 'pdf-to-image', 'pdf-to-word'];
const result = `<div class="done res">
<div class="resgrid">
<div class="respage">${doc('color', 0, true)}<span class="pof">الصفحة ${num(1)} من ${num(5)}</span></div>
<div class="resinfo">
<div class="okhead"><span class="okmark">${I('check', 'bold')}</span><div class="grow"><h2 class="h1">الملف جاهز</h2><span class="facts">${num(5)} صفحات، ${num('51.2')} كيلوبايت</span></div></div>
${nameField('only-d')}
<button class="btn act big wide only-d" type="button">${I('floppy-disk', 'fill')}حفظ</button>
<div class="savedrow only-d">${I('check-circle', 'fill')}<span>حُفظ في مجلد «المستندات»</span><button class="linkbtn" type="button">${I('folder-open')}إظهار في المجلد</button></div>
</div>
</div>
${nameField('only-p')}
<h3 class="sh">أكمل على الملف نفسه</h3>
<div class="nexttools">${NEXT.map((id, i) => tool(id, { cls: i > 5 ? 'only-d' : '' })).join('')}</div>
</div>`;
const pinned = `<div class="cta pin only-p"><div class="pinrow"><button class="btn act big" type="button">${I('floppy-disk', 'fill')}حفظ</button><button class="btn ghost big" type="button">${I('share-network')}مشاركة</button></div></div>`;
const mergedSide = `<aside class="side card only-d"><h3 class="sh" style="margin:0"><span>دُمجت ${num(3)} ملفات بهذا الترتيب</span></h3><div class="merged">${[['text1.pdf', 'صفحتان', '18.4'], ['text2.pdf', 'صفحتان', '17.1'], ['text3.pdf', 'صفحة واحدة', '16.7']].map(([n, p, k]) => `<div class="rfile">${doc('color', 0, true)}<span><bdi class="fname">${n}</bdi><small>${p}، ${num(k)} كيلوبايت</small></span></div>`).join('')}</div><div class="cta"><button class="btn ghost wide" type="button">${I('plus')}ملفات أخرى</button></div></aside>`;

const aTool = shell('A · دمج PDF', `<div class="page tpage hue hue-red">${thead}<div class="work"><section class="stage card">${result}</section>${mergedSide}</div>${pinned}</div>`, { focus: true });

const gsteps = `<ol class="gsteps card"><li class="gstep"><span class="dot">${I('check', 'bold')}</span><span class="gtx"><strong>الملفات</strong><small>${num(3)} ملفات، ${num(5)} صفحات</small></span></li><li class="gline"></li><li class="gstep"><span class="dot">${I('check', 'bold')}</span><span class="gtx"><strong>الإعدادات</strong><small>بالترتيب الذي اخترته</small></span></li><li class="gline"></li><li class="gstep on"><span class="dot num">3</span><span class="gtx"><strong>النتيجة</strong><small>احفظ الملف أو أكمل عليه</small></span></li></ol>`;
const bTool = shell('B · دمج PDF', `<div class="page tpage hue hue-red">${thead}${gsteps}<div class="work one"><section class="stage card">${result}</section></div>${pinned}</div>`, { focus: true });

/* ---------- scanner review ---------- */
const LOOKS = [['original', 'الأصل'], ['color', 'ألوان تلقائية'], ['gray', 'رمادي'], ['bw', 'أبيض وأسود'], ['shadow', 'إزالة الظلال']];
const shead = (line) => `<header class="thead"><button class="iconbtn on-card" type="button">${I('arrow-right')}</button><div class="ttx"><h1 class="h1">صفحات المسح</h1><div class="shint">${line}</div></div><span class="local only-d">${I('shield-check', 'fill')}<span>على جهازك، دون إنترنت</span></span></header>`;
const exportSide = `<aside class="side card opts only-d">
<h2 class="h2">التصدير</h2>
<div class="field"><span class="label">اسم الملف</span><div class="input"><input value="مسح &lrm;2026-12-22"><span class="unit" dir="ltr">.pdf</span></div></div>
<div class="field"><span class="label">الصيغة</span><div class="seg"><button class="on" type="button">PDF</button><button type="button">JPG</button><button type="button">PNG</button></div></div>
<div class="field"><span class="label">مقاس الصفحة</span><div class="seg"><button class="on" type="button">A4</button><button type="button">Letter</button><button type="button">كما هي</button></div></div>
<div class="field"><span class="label">الجودة والحجم المتوقع</span><div class="seg q3"><button type="button">صغير<small>${num('0.6')} ميجابايت</small></button><button class="on" type="button">متوسط<small>${num('1.4')} ميجابايت</small></button><button type="button">عالٍ<small>${num('3.1')} ميجابايت</small></button></div></div>
<button class="sw on" type="button"><span class="stx"><strong>نص قابل للبحث</strong><small>عربي وإنجليزي</small></span><span class="track"></span></button>
<div class="cta"><button class="btn big wide" type="button">${I('export')}تصدير PDF</button><span class="hint">المسح محفوظ على جهازك حتى لو أُغلق التطبيق.</span></div>
</aside>`;
const exportPin = (above = '') => `<div class="cta pin only-p">${above}<button class="btn big wide" type="button">${I('export')}تصدير</button></div>`;

const looksStrip = (cls) => `<div class="looks ${cls}"><h3 class="sh"><span>المظهر</span><span class="muted" style="font-weight:400">لكل الصفحات</span></h3><div class="lookrow">${LOOKS.map(([k, ar]) => `<button class="look ${k === 'color' ? 'on' : ''}" type="button">${doc(k, 0)}<span>${ar}</span></button>`).join('')}</div></div>`;
const pg = (i) => `<div class="pg">${doc('color', i)}<div class="pfoot"><span class="pn">صفحة ${num(i + 1)}</span><button class="iconbtn sm" type="button">${I('dots-three-vertical', 'bold')}</button></div></div>`;
const aScan = shell(
	'A · مراجعة المسح',
	`<div class="page tpage apage">${shead(`${num(5)} صفحات · <span class="only-d">المس الصفحة لتعديلها، واسحبها لترتيبها</span><span class="only-p">المس للتعديل، واسحب للترتيب</span>`)}
<div class="work"><section class="stage card scanstage"><div class="pgrid agrid">${[0, 1, 2, 3, 4].map(pg).join('')}<button class="pg add" type="button">${I('camera')}<span>أضف صفحة</span></button></div>${looksStrip('only-d')}</section>${exportSide}</div>
${exportPin(looksStrip(''))}</div>`,
	{ on: 'scan', focus: true }
);

const film = `<div class="film">${[0, 1, 2, 3, 4].map((i) => `<button class="pgt ${i === 1 ? 'on' : ''}" type="button">${doc('color', i)}<small class="num">${i + 1}</small></button>`).join('')}<button class="addp" type="button">${I('camera')}</button></div>`;
const bScan = shell(
	'B · مراجعة المسح',
	`<div class="page tpage bpage">${shead(`الصفحة ${num(2)} من ${num(5)} · اسحب لعرض التالية`)}
<div class="work"><section class="stage card bscanstage"><div class="bstage">${film}<div class="bview">
<div class="edbar"><button class="tb" type="button">${I('crop')}<span>الحدود</span></button><button class="tb" type="button">${I('arrow-clockwise')}<span>تدوير</span></button><button class="tb" type="button">${I('camera')}<span>إعادة الالتقاط</span></button><button class="tb" type="button" style="margin-inline-start:auto">${I('trash')}<span>حذف الصفحة</span></button></div>
<div class="bwell"><button class="iconbtn" type="button">${I('caret-right', 'bold')}</button>${doc('color', 1)}<button class="iconbtn" type="button">${I('caret-left', 'bold')}</button><span class="pcountpill num">2 / 5</span></div>
<div class="lookchips chips"><span class="lbl">المظهر لكل الصفحات</span>${LOOKS.map(([k, ar]) => `<button class="chip ${k === 'color' ? 'on' : ''}" type="button">${doc(k, 1)}<span>${ar}</span></button>`).join('')}</div>
</div></div></section>${exportSide}</div>
${exportPin()}</div>`,
	{ on: 'scan', focus: true }
);

for (const [name, html] of Object.entries({ 'a-home': aHome, 'a-tool': aTool, 'a-scan': aScan, 'b-home': bHome, 'b-tool': bTool, 'b-scan': bScan })) fs.writeFileSync(path.join(here, name + '.html'), html);
console.log('wrote 6 pages');
