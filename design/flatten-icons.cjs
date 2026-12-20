// Step 2 of 2: turns build/icons-src.json (class-based drawings) into standalone icons/<tool-id>.svg.
// Every colour is written as a plain attribute: no <style>, no class names, and the gradient id is unique
// per file (ol-<tool-id>), so any number of icons can be inlined into one page without clashing.
// usage (cwd = web): node ../apps/out/design/d/build/flatten-icons.cjs
const fs = require('fs');
const { chromium } = require(process.cwd() + '/node_modules/playwright');
const D = 'E:/Projects/office-lab/apps/out/design/d';
const SRC = JSON.parse(fs.readFileSync(D + '/build/icons-src.json', 'utf8'));

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const html = `<!doctype html><style>${SRC.css}</style>` + Object.entries(SRC.icons).map(([id, i]) =>
    `<svg data-id="${id}" viewBox="0 0 48 48" class="ic c2 h-${i.hue}" style="--tile:${i.g2};--p2:#ffffffb8">${i.body}</svg>`).join('');
  await p.setContent(html);
  const out = await p.evaluate(() => {
    const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const col = s => { // -> [hex, alpha]
      if (!s || s === 'none') return null;
      cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = s; cv.fillRect(0, 0, 1, 1);
      const m = /rgba?\(([^)]+)\)/.exec(s); const v = m[1].split(/[, /]+/).map(Number);
      const hex = '#' + v.slice(0, 3).map(n => Math.round(n).toString(16).padStart(2, '0')).join('');
      return [hex, v.length > 3 ? +v[3].toFixed(2) : 1];
    };
    const num = s => +parseFloat(s).toFixed(2);
    const res = {};
    for (const svg of document.querySelectorAll('svg[data-id]')) {
      for (const el of [...svg.querySelectorAll('path,rect,circle,ellipse,line,polygon,polyline')]) {
        const cs = getComputedStyle(el); const f = col(cs.fill), s = col(cs.stroke);
        if (!f && !s) { el.remove(); continue; }
        const a = {};
        if (f) { a.fill = f[0]; if (f[1] < 1) a['fill-opacity'] = f[1]; }
        if (s) {
          a.stroke = s[0]; if (s[1] < 1) a['stroke-opacity'] = s[1]; a['stroke-width'] = num(cs.strokeWidth);
          if (cs.strokeLinecap !== 'round') a['stroke-linecap'] = cs.strokeLinecap;
          if (cs.strokeLinejoin !== 'round') a['stroke-linejoin'] = cs.strokeLinejoin;
          if (cs.strokeDasharray !== 'none') a['stroke-dasharray'] = cs.strokeDasharray.replace(/px/g, '').replace(/,\s*/g, ' ');
          if (cs.paintOrder !== 'normal' && cs.paintOrder !== 'fill') a['paint-order'] = 'stroke';
        }
        for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'paint-order', 'class', 'style', 'opacity']) el.removeAttribute(k);
        for (const k in a) el.setAttribute(k, a[k]);
      }
      for (const g of svg.querySelectorAll('g')) for (const k of ['class', 'style', 'stroke-width', 'paint-order']) g.removeAttribute(k);
      // unwrap groups that no longer carry anything
      for (const g of [...svg.querySelectorAll('g')]) if (!g.attributes.length) g.replaceWith(...g.childNodes);
      res[svg.dataset.id] = svg.innerHTML;
    }
    return res;
  });
  await b.close();
  const js = {};
  for (const [id, body] of Object.entries(out)) {
    const i = SRC.icons[id];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><linearGradient id="ol-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${i.g1}"/><stop offset="1" stop-color="${i.g2}"/></linearGradient></defs><rect width="48" height="48" rx="12.5" fill="url(#ol-${id})"/><g fill="none" stroke-linecap="round" stroke-linejoin="round" transform="translate(4.8 4.8) scale(.8)">${body}</g></svg>\n`;
    if (/<style|class=|style=|var\(/.test(svg)) throw new Error('not flat: ' + id);
    fs.writeFileSync(`${D}/icons/${id}.svg`, svg);
    js[id] = i.hue;
  }
  // hue of every tool + the hue ramps, for the pages and for DESIGN.md
  fs.writeFileSync(D + '/build/hues.json', JSON.stringify({ tool: js, ramps: SRC.hues }, null, 1));
  console.log('flat icons', Object.keys(out).length);
})();
