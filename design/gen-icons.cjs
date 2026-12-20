// Builds the Office Lab icon set (colour tiles). Step 1 of 2: writes build/icons-src.json; flatten-icons.cjs then writes icons/*.svg.
// usage: node build/gen-icons.cjs  (any cwd). Needs opentype.js, @fontsource/readex-pro and @phosphor-icons/core from ../c/_npm.
const fs=require('fs'),path=require('path');
const ROOT='E:/Projects/office-lab/apps/out/design/c';
const NM=ROOT+'/_npm/node_modules';
const opentype=require(NM+'/opentype.js');
const cfg=require('E:/Projects/office-lab/web/src/lib/site-config.json');
const ld=f=>{const b=fs.readFileSync(f);return opentype.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))};
const FONT={lat:ld(NM+'/@fontsource/readex-pro/files/readex-pro-latin-700-normal.woff'),ar:ld(NM+'/@fontsource/readex-pro/files/readex-pro-arabic-700-normal.woff')};
const R=n=>+(+n).toFixed(2);

/* ---------- primitives (48x48 canvas) ---------- */
const G=(hue,...k)=>`<g class="h-${hue}">${k.join('')}</g>`;
const pa=(d,c='l',x='')=>`<path class="${c}" d="${d}"${x}/>`;
const rc=(x,y,w,h,r=0,c='p',x2='')=>`<rect class="${c}" x="${R(x)}" y="${R(y)}" width="${R(w)}" height="${R(h)}" rx="${r}"${x2}/>`;
const ci=(cx,cy,r,c='f')=>`<circle class="${c}" cx="${R(cx)}" cy="${R(cy)}" r="${r}"/>`;
const ln=(x1,y1,x2,y2,c='l',x='')=>`<path class="${c}" d="M${R(x1)} ${R(y1)}L${R(x2)} ${R(y2)}"${x}/>`;
const lines=(xr,ys,lens,c='l2')=>ys.map((y,i)=>ln(xr-(lens[i]??lens[0]),y,xr,y,c)).join('');
function sheet(x,y,w,h,o={}){const f=o.f??7,r=o.r??3.5,c=o.c||'p';
  const body=`<path class="${c}" d="M${x+f} ${y}H${x+w-r}a${r} ${r} 0 0 1 ${r} ${r}V${y+h-r}a${r} ${r} 0 0 1-${r} ${r}H${x+r}a${r} ${r} 0 0 1-${r}-${r}V${y+f}Z"/>`;
  const flap=o.flap===false?'':`<path class="fl" d="M${x+f} ${y}V${R(y+f-1.6)}a1.6 1.6 0 0 1-1.6 1.6H${x}Z"/>`;
  return body+flap}
function arr(x1,y1,x2,y2,c='o',hs=3.2){const a=Math.atan2(y2-y1,x2-x1),p=(d)=>`${R(x2-hs*Math.cos(a+d))} ${R(y2-hs*Math.sin(a+d))}`;
  return `<path class="${c}" d="M${R(x1)} ${R(y1)}L${R(x2)} ${R(y2)}M${p(.7)}L${R(x2)} ${R(y2)}L${p(-.7)}"/>`}
function head(x,y,a,c='o',hs=3.2){const p=(d)=>`${R(x-hs*Math.cos(a+d))} ${R(y-hs*Math.sin(a+d))}`;return `M${p(.7)}L${R(x)} ${R(y)}L${p(-.7)}`}
function arc(cx,cy,r,a0,a1,c='o',withHead=true){const t=d=>d*Math.PI/180,x0=cx+r*Math.cos(t(a0)),y0=cy+r*Math.sin(t(a0)),x1=cx+r*Math.cos(t(a1)),y1=cy+r*Math.sin(t(a1));
  const sweep=a1>a0?1:0,large=Math.abs(a1-a0)>180?1:0;const tang=t(a1)+(sweep?Math.PI/2:-Math.PI/2);
  // nudge the head angle a little toward the chord so it looks natural on small radii
  return `<path class="${c}" d="M${R(x0)} ${R(y0)}A${r} ${r} 0 ${large} ${sweep} ${R(x1)} ${R(y1)}${withHead?head(x1,y1,tang+(sweep?-.25:.25)):''}"/>`}
function T(str,cx,cy,size,c='f',font='lat'){const p=FONT[font].getPath(str,0,0,size);const b=p.getBoundingBox();
  const dx=cx-(b.x1+b.x2)/2,dy=cy-(b.y1+b.y2)/2;const q=FONT[font].getPath(str,dx,dy,size);return `<path class="${c}" d="${q.toPathData(2)}"/>`}
const phCache={};
function ph(name,cx,cy,size,c='f',o={}){const w=o.w||'fill';const k=name+'|'+w;
  if(!phCache[k]){const f=`${NM}/@phosphor-icons/core/assets/${w}/${name}${w==='regular'?'':'-'+w}.svg`;if(!fs.existsSync(f))throw new Error('no phosphor '+k);
    phCache[k]=fs.readFileSync(f,'utf8').replace(/^<svg[^>]*>/,'').replace(/<\/svg>\s*$/,'')}
  const s=size/256;const halo=o.halo?` hl" stroke-width="${R((o.halo===true?2.6:o.halo)/s)}" paint-order="stroke`:'';
  const rot=o.rot?` rotate(${o.rot} 128 128)`:'';
  return `<g class="${c}${halo}" transform="translate(${R(cx-size/2)} ${R(cy-size/2)}) scale(${R(s*1000)/1000})${rot}">${phCache[k]}</g>`}
const chip=(cx,cy,name,r=8,gs=1.28,o={})=>ci(cx,cy,r,'ch')+ph(name,cx,cy,r*gs,'cg',o);
function badge(label,x,y,o={}){const n=label.length;const size=o.size??(n<=3?10.4:n===4?9.4:8.4);const bb=FONT.lat.getPath(label,0,0,size).getBoundingBox();const w=o.w??R(Math.max(17,bb.x2-bb.x1+8.5)),h=o.h??15;const yy=Math.min(y,46-h);
  return rc(x,yy,w,h,4.4,'b')+T(label,x+w/2,yy+h/2,size,'bt')}

/* ---------- shared motifs ---------- */
const D=(o={})=>sheet(11,5,26,38,o);                                   // the standard sheet
const DL=(ys=[14,19.5,25],lens=[16,16,10])=>lines(33,ys,lens);          // Arabic text lines, right aligned
const mount=(x,y,w,h,c='f')=>pa(`M${R(x)} ${R(y+h)}L${R(x+w*.3)} ${R(y+h*.32)}L${R(x+w*.5)} ${R(y+h*.68)}L${R(x+w*.68)} ${R(y+h*.42)}L${R(x+w)} ${R(y+h)}Z`,c+' rj');
function pic(x,y,w,h,o={}){return rc(x,y,w,h,o.r??4.5,o.c||'p')+(o.sun===false?'':ci(x+w*.72,y+h*.3,Math.min(w,h)*.1,'a'))+(o.m===false?'':mount(x+w*.14,y+h*.44,w*.72,h*.4))}
function vid(x,y,w,h,o={}){const cx=x+w/2,cy=y+h/2,s=Math.min(w,h)*.2;return rc(x,y,w,h,o.r??5.5,'p')+pa(`M${R(cx-s*.75)} ${R(cy-s)}L${R(cx+s*1.05)} ${R(cy)}L${R(cx-s*.75)} ${R(cy+s)}Z`,'f rj')}
const checker=(x,y,n,q,c='tf')=>{let s='';for(let i=0;i<n;i++)for(let j=0;j<n;j++)if((i+j)%2===0)s+=rc(x+i*q,y+j*q,q,q,0,c);return s};
const corners=(a=4,b=44,L=7,r=4,c='o')=>pa(`M${a} ${a+L}V${a+r}a${r} ${r} 0 0 1 ${r}-${r}H${a+L}M${b-L} ${a}H${b-r}a${r} ${r} 0 0 1 ${r} ${r}V${a+L}M${b} ${b-L}V${b-r}a${r} ${r} 0 0 1-${r} ${r}H${b-L}M${a+L} ${b}H${a+r}a${r} ${r} 0 0 1-${r}-${r}V${b-L}`,c);
const grid=(x,y,w,h,rows=3,c='l2')=>{let s='';for(let i=1;i<=rows;i++)s+=ln(x,y+h*i/(rows+1),x+w,y+h*i/(rows+1),c);return s+ln(x+w*.62,y+h/(rows+1),x+w*.62,y+h,c)};
const table=(x,y,w,h)=>rc(x,y,w,h,3.5,'p')+pa(`M${x} ${y+3.5}a3.5 3.5 0 0 1 3.5-3.5H${x+w-3.5}a3.5 3.5 0 0 1 3.5 3.5V${R(y+h*.27)}H${x}Z`,'tf')+rc(x,y,w,h,3.5,'p nf')+ln(x,y+h*.27,x+w,y+h*.27)+ln(x,y+h*.52,x+w,y+h*.52,'l2')+ln(x,y+h*.76,x+w,y+h*.76,'l2')+ln(x+w*.6,y+h*.27,x+w*.6,y+h,'l2');
const book=(x,y,w,h)=>rc(x,y,w,h,4,'p')+ln(x+w-6,y,x+w-6,y+h)+pa(`M${x+5} ${y}V${y+12}l3-2.6 3 2.6V${y}Z`,'a rj');
// format marks: drawn centred on (cx,cy), sized s
const MARK={
  pdf:(cx,cy,s)=>T('PDF',cx+(s<11?-1.2:0),cy,s*.9),
  w:(cx,cy,s)=>T('W',cx,cy,s*1.02), x:(cx,cy,s)=>T('X',cx,cy,s*1.02), p:(cx,cy,s)=>T('P',cx,cy,s*1.02),
  img:(cx,cy,s)=>ci(cx+s*.3,cy-s*.36,s*.17,'a')+mount(cx-s*.62,cy-s*.12,s*1.24,s*.6),
  txt:(cx,cy,s)=>lines(cx+s*.6,[cy-s*.42,cy,cy+s*.42],[s*1.2,s*1.2,s*.7],'l'),
  code:(cx,cy,s)=>pa(`M${R(cx-s*.2)} ${R(cy-s*.42)}L${R(cx-s*.66)} ${R(cy)}L${R(cx-s*.2)} ${R(cy+s*.42)}M${R(cx+s*.2)} ${R(cy-s*.42)}L${R(cx+s*.66)} ${R(cy)}L${R(cx+s*.2)} ${R(cy+s*.42)}`,'l'),
  globe:(cx,cy,s)=>ph('globe-simple',cx,cy,s*1.5,'f',{w:'bold'}),
  chat:(cx,cy,s)=>ph('chat-circle-dots',cx,cy,s*1.55),
  any:(cx,cy,s)=>ph('shapes',cx,cy,s*1.45),
  md:(cx,cy,s)=>T('MD',cx,cy,s*1.0), tex:(cx,cy,s)=>T('TeX',cx+(s<11?-1:0),cy,s*.9),
  user:(cx,cy,s)=>ph('user',cx,cy,s*1.45),
  book:(cx,cy,s)=>ph('book-open',cx,cy,s*1.5),
  A:(cx,cy,s)=>T('A',cx,cy,s*1.02), ain:(cx,cy,s)=>T('ع',cx,cy,s*1.15,'f','ar'),
};
// conversion: source sheet behind on the right, result sheet in front on the left (Arabic reading order), arrow from one to the other
function conv(src,sh,dst,dh){return G(sh,sheet(19,3,25,29,{f:6,c:'p2'}),MARK[src](34,11.6,10))+G(dh,sheet(4,19,25,26,{f:6}),MARK[dst](16.6,33,11.5))+CARR}
const CARR=pa(`M39.5 36v1.5a4 4 0 0 1-4 4h-2.6${head(32.6,41.5,Math.PI)}`,'o');
// file type: content + wide format label
const ftype=(inner,label,o={})=>inner+(o.bh?G(o.bh,badge(label,3,o.y??27)):badge(label,3,o.y??27));
const DX=()=>sheet(14,4,27,38);

/* ---------- the 114 icons ---------- */
const I={};const def=(id,hue,body)=>{if(I[id])throw new Error('dup '+id);I[id]={hue,body}};

// PDF: organise
def('merge-pdf','red',sheet(19,4,21,27,{f:6,c:'p2'})+lines(36,[13,18],[11,7])+sheet(8,17,21,27,{f:6})+lines(25,[28,33,38],[12,12,7])+arr(5,5,11.5,11.5)+arr(43,43,36.5,36.5));
def('organize-pdf','red',sheet(4,6,17,24,{f:5})+T('2',12.5,19.5,11)+sheet(27,6,17,24,{f:5})+T('1',35.5,19.5,11)+pa(`M13 38.5q11 7 22 0${head(35,38.5,-.62)}${head(13,38.5,Math.PI+.62)}`,'o'));
def('split-pdf','red',pa('M18 3H33.5a3.5 3.5 0 0 1 3.5 3.5V19H11V10Z','p')+pa('M18 3V8.4a1.6 1.6 0 0 1-1.6 1.6H11Z','fl')+lines(33,[13.5],[12])+pa('M11 29H37V41.5a3.5 3.5 0 0 1-3.5 3.5H14.5a3.5 3.5 0 0 1-3.5-3.5Z','p')+lines(33,[35,40],[16,9])+ln(3,24,29,24,'o',' stroke-dasharray="2.6 3.4"')+ph('scissors',38.5,24,14,'of',{rot:180}));
def('extract-pdf-pages','red',sheet(19,4,23,32,{f:6,c:'p2'})+rc(25,13,11,14,2,'l2 dash')+sheet(5,21,19,24,{f:5.5})+lines(20,[31,36,41],[11,11,6])+arr(32,20,26.5,25.5,'l'));
def('delete-pdf-pages','red',D()+ph('trash',24,26.5,19,'a'));
def('rotate-pdf','red',sheet(14,11,20,27,{f:6})+lines(30,[22,27,32],[12,12,7])+arc(24,24.5,20,-62,8)+arc(24,24.5,20,118,188));
def('crop-pdf','red',D({c:'p2'})+pa('M19 11V30H35M14 16H30V37','l w2'));
def('pdf-add-blank-pages','red',sheet(19,4,21,27,{f:6,c:'p2'})+lines(36,[13,18],[11,7])+sheet(8,17,21,27,{f:6})+pa('M18.5 25.5v11M13 31h11','al w3'));
def('pdf-split-halves','red',pa('M5 14.5a3.5 3.5 0 0 1 3.5-3.5H21V37H8.5a3.5 3.5 0 0 1-3.5-3.5Z','p')+pa('M27 11H39.5a3.5 3.5 0 0 1 3.5 3.5V33.5a3.5 3.5 0 0 1-3.5 3.5H27Z','p')+lines(17.5,[18,24,30],[8.5,8.5,5])+lines(39.5,[18,24,30],[8.5,8.5,5])+ln(24,5,24,43,'o',' stroke-dasharray="2.6 3.4"'));
def('pdf-n-up','red',D()+rc(15,14,8,10,1.6,'fl')+rc(25,14,8,10,1.6,'fl')+rc(15,27,8,10,1.6,'fl')+rc(25,27,8,10,1.6,'fl'));
def('pdf-booklet','red',pa('M24 12.5C20 8.6 12 8 5 9.6V36.6C12 35 20 35.6 24 39.5Z','p')+pa('M24 12.5C28 8.6 36 8 43 9.6V36.6C36 35 28 35.6 24 39.5Z','p')+pa('M9.5 16c3-.5 7-.3 10 1M9.5 22c3-.5 7-.3 10 1M9.5 28c3-.5 7-.3 10 1M38.5 16c-3-.5-7-.3-10 1M38.5 22c-3-.5-7-.3-10 1M38.5 28c-3-.5-7-.3-10 1','l2')+pa('M24 17.5v3.5M24 29v3.5','al w3'));
def('pdf-page-size','red',rc(5,4,38,40,4.5,'o dash')+sheet(15,15,23,29,{f:6})+T('A4',26.5,31,10.5));
// PDF: edit and sign
def('sign-pdf','ink',D()+lines(33,[14,19.5],[16,11])+pa('M15 33.5c1.6-5.5 4.2-6 4.2-1.6s2.6 3.4 4.4-1.6 2.6 2.8 5 1.2','l w2')+ln(15,38,33,38,'l2',' stroke-dasharray="1.5 3"')+ph('pen-nib',36.5,27.5,19,'a',{halo:true}));
def('edit-pdf','ink',D()+T('T',27.5,18,13)+ln(18.5,12,18.5,24,'al w2')+rc(15,28.5,18,10,2.2,'fl')+ci(28.5,32,1.5,'a')+mount(17,33,11,4.5));
def('fill-pdf-form','ink',D()+rc(28,12.5,5,5,1.4,'l')+pa('M29.3 15.1l1 1 1.6-2','l')+ln(15,15,24.5,15,'l2')+rc(28,20.5,5,5,1.4,'l')+ln(15,23,24.5,23,'l2')+rc(15,29.5,18,8,2.2,'fl')+ln(29.5,31.6,29.5,35.4,'al w2'));
def('pdf-page-numbers','ink',D()+DL([14,19.5,25],[16,16,10])+rc(19,30,10,9.5,3,'b')+T('1',24,34.8,7.4,'bt'));
def('watermark-pdf','ink',D()+DL([14,37],[16,10])+ph('drop',24,25.8,17,'a'));
def('pdf-header-footer','ink',D()+rc(17.5,10.5,15.5,4.6,1.6,'a')+lines(33,[20.5,25,29.5],[16,16,10])+rc(15,34,18,4.6,1.6,'a'));
def('pdf-letterhead','ink',D()+ph('buildings',29,13.8,10.5,'a')+ln(15,14.5,21.5,14.5,'l')+ln(15,20.5,33,20.5,'l')+lines(33,[26,31],[16,11])+ln(19,38,29,38,'l2'));
def('redact-pdf','ink',D()+DL([14],[16])+rc(15,18,18,5.4,1.6,'f')+lines(33,[28.3],[5])+rc(15,25.6,11,5.4,1.6,'f')+DL([36],[12]));
def('pdf-metadata','ink',D()+DL([14],[16])+ph('info',24,28,18,'a'));
def('pdf-grayscale','ink',D()+ci(24,26,8.6,'w')+pa('M24 17.4a8.6 8.6 0 0 1 0 17.2Z','f')+ci(24,26,8.6,'l'));
def('flatten-pdf','ink',D()+pa('M24 12l8 4-8 4-8-4Z','fl rj')+arr(24,22.5,24,29,'l',2.6)+pa('M16 34l8-3 8 3-8 3Z','f rj'));
def('compare-pdf','ink',sheet(4,8,17,31,{f:5})+lines(17.5,[18,28.5,33.5],[9,9,6])+rc(8.2,21.4,9.6,4,1.3,'a')+sheet(27,8,17,31,{f:5})+lines(40.5,[18,23,33.5],[9,9,6])+rc(31.2,26.4,9.6,4,1.3,'a'));
// to PDF
def('image-to-pdf','teal',conv('img','teal','pdf','red'));
def('word-to-pdf','blue',conv('w','blue','pdf','red'));
def('excel-to-pdf','green',conv('x','green','pdf','red'));
def('powerpoint-to-pdf','amber',conv('p','amber','pdf','red'));
def('convert-to-pdf','red',conv('any','slate','pdf','red'));
def('html-to-pdf','slate',conv('code','slate','pdf','red'));
def('url-to-pdf','ink',conv('globe','ink','pdf','red'));
def('whatsapp-to-pdf','green',conv('chat','green','pdf','red'));
// from PDF
def('pdf-to-image','teal',conv('pdf','red','img','teal'));
def('pdf-to-word','blue',conv('pdf','red','w','blue'));
def('pdf-to-excel','green',conv('pdf','red','x','green'));
def('pdf-to-text','slate',conv('pdf','red','txt','slate'));
def('extract-pdf-images','teal',G('red',sheet(17,3,26,36,{f:6.5,c:'p2'})+lines(38.5,[12,17],[14,9])+rc(25,22,13.5,11,2,'l2 dash'))+pic(4,24,23,20,{r:4}));
def('pdf-to-pdfa','red',ftype(DX()+ph('archive',28.5,15.5,15,'a'),'PDF/A',{y:27}));
// compress and protect
def('compress-pdf','red',sheet(11,14,26,20,{f:5.5})+lines(33,[22.5,28],[16,10])+arr(24,2.5,24,10)+arr(24,45.5,24,38));
def('compress-pdf-strong','red',sheet(11,17,26,14,{f:5})+ph('lightning',24,24,11,'a')+pa('M20.2 3.6L24 7.4l3.8-3.8M20.2 9.2L24 13l3.8-3.8M20.2 44.4L24 40.6l3.8 3.8M20.2 38.8L24 35l3.8 3.8','o'));
def('protect-pdf','slate',D()+DL([14],[16])+ph('lock-simple',24,28.5,19,'a'));
def('unlock-pdf','slate',D()+DL([14],[10])+ph('lock-simple-open',24,27.5,19,'a'));
def('repair-pdf','red',D()+pa('M27 5.5l-4 6 4.5 3.5-3.5 5.5','l')+lines(33,[26,31],[10,16])+ph('wrench',16.5,36,20,'a',{halo:true}));

// Images
const FT=(label,bh)=>ftype(pic(8,5,36,29),label,{bh,y:28});
def('convert-to-jpg','teal',FT('JPG'));
def('convert-to-png','teal',rc(8,5,36,29,4.5,'p2')+checker(11,7.5,4,6.5).replace(/<rect[^>]*y="27"[^>]*>/g,'')+ci(34,14,2.9,'a')+mount(19,18,20,10.5)+rc(8,5,36,29,4.5,'p2 nf')+badge('PNG',3,28));
def('convert-to-webp','teal',rc(8,5,36,29,4.5,'p')+ph('globe-simple',31.5,16,15,'f',{w:'bold'})+badge('WEBP',3,28));
def('convert-to-avif','teal',rc(8,5,36,29,4.5,'p')+ph('sparkle',31,15.5,15,'a')+mount(13,21,14,8)+badge('AVIF',3,28));
def('convert-to-ico','teal',rc(10,4,31,31,9,'p')+ci(31,14,2.6,'a')+mount(16,18,19,10)+badge('ICO',3,29));
def('heic-to-jpg','teal',rc(16,3,21,42,5.5,'p')+ci(26.5,14,5,'fl')+ci(26.5,14,1.9,'f')+ln(23.5,40,29.5,40,'l')+badge('JPG',4,25));
def('image-to-svg','teal',rc(4,4,40,40,7,'p')+pa('M12 34C15 14 31 32 36 13','l w2')+ln(12,34,20,24.5,'l2')+ln(36,13,29,22.5,'l2')+rc(8.8,30.8,6.4,6.4,1.5,'fl')+rc(32.8,9.8,6.4,6.4,1.5,'fl')+ci(20,24.5,2.2,'a')+ci(29,22.5,2.2,'a'));
def('favicon-generator','teal',rc(5,7,38,34,5.5,'p')+ln(5,16.5,43,16.5)+ci(37.5,11.8,1.3,'f')+ci(33.3,11.8,1.3,'f')+ci(29.1,11.8,1.3,'f')+ph('star',24,28.6,15,'a'));
def('compress-image','teal',pic(10,12,28,24)+arr(3.5,5.5,8.5,10.5)+arr(44.5,42.5,39.5,37.5)+arr(44.5,5.5,39.5,10.5)+arr(3.5,42.5,8.5,37.5));
def('resize-image','teal',rc(5,5,38,38,5,'o dash')+pic(5,22,22,21,{r:4})+arr(29,19,38,10));
def('crop-rotate-image','teal',rc(13.5,13.5,21,21,1,'p ns')+ci(29,19.5,2.2,'a')+mount(16.5,23,15,8.5)+pa('M13 4.5V35H43.5M4.5 13H35V43.5','o w2'));
def('remove-image-metadata','teal',pic(8,6,36,29)+ci(13.5,35,8.6,'ch')+ph('map-pin',13.5,35,11,'cg')+ln(8.6,30.1,18.4,39.9,'chl'));
def('watermark-image','teal',pic(6,8,36,30,{sun:false})+ph('drop',30.5,19,13,'a')+'');
def('remove-background','teal',rc(6,6,36,36,6,'p2')+checker(9,9,5,6)+ph('user',24,27,24,'f')+rc(6,6,36,36,6,'p2 nf'));
def('upscale-image','teal',pic(13,13,30,30)+ph('sparkle',10.5,10.5,17,'a',{halo:true})+ph('sparkle',21.5,6,7,'oa'));
def('url-to-image','teal',rc(5,7,38,34,5.5,'p')+ln(5,16.5,43,16.5)+ci(37.5,11.8,1.3,'f')+ci(33.3,11.8,1.3,'f')+ph('camera',24,28.8,16,'a'));

// Data
const XD=(label)=>ftype(DX()+T('X',27.5,16,13),label,{y:26});
def('excel-to-csv','green',XD('CSV'));
def('excel-to-json','green',XD('JSON'));
def('excel-to-html','green',XD('HTML'));
def('excel-to-markdown','green',XD('MD'));
def('excel-to-sql','green',XD('SQL'));
def('convert-to-excel','green',conv('any','slate','x','green'));
const CD=(glyph,label)=>ftype(DX()+glyph,label,{y:26});
def('convert-to-json','slate',CD(T('{ }',27.5,15.5,13),'JSON'));
def('convert-to-yaml','slate',CD(ci(35.5,11.5,1.3,'f')+ln(22,11.5,31.5,11.5)+ci(35.5,16.5,1.3,'f')+ln(25,16.5,31.5,16.5)+ci(35.5,21.5,1.3,'f')+ln(20,21.5,31.5,21.5),'YAML'));
def('convert-to-xml','slate',CD(MARK.code(27.5,16,10),'XML'));
def('convert-to-toml','slate',CD(T('[ ]',27.5,15.5,13),'TOML'));
def('merge-excel','green',table(3,8,15,22)+table(30,8,15,22)+pa('M24 15.2v7.6M20.2 19h7.6','oa w3')+pa(`M10.5 34.5v1.5a3.5 3.5 0 0 0 3.5 3.5h20a3.5 3.5 0 0 0 3.5-3.5v-1.5M24 39.5v4.6${head(24,44.6,Math.PI/2,'o',2.8)}`,'o'));
def('split-excel','green',table(4,13,15,26)+table(29,13,15,26)+ln(24,16,24,44,'o',' stroke-dasharray="2.6 3.4"')+ph('scissors',24,8,13,'of',{rot:-90}));
def('remove-duplicates','green',rc(5,5,38,10.5,3.5,'p')+ci(37,10.25,1.7,'f')+ln(11,10.25,31,10.25,'l2')+rc(5,18.75,38,10.5,3.5,'p')+ci(37,24,1.7,'f')+ln(11,24,31,24,'l2')+rc(5,32.5,38,10.5,3.5,'o dash')+pa('M21 34.8l6 6M27 34.8l-6 6','oa w3'));
def('clean-data','green',table(9,5,30,34)+ph('broom',14.5,35,21,'a',{halo:true})+ph('sparkle',40,40.5,9,'oa'));
def('excel-to-vcard','green',conv('x','green','user','blue'));
def('vcard-to-excel','blue',conv('user','blue','x','green'));

// Documents
def('markdown-to-pdf','blue',conv('md','blue','pdf','red'));
def('markdown-to-html','blue',conv('md','blue','code','slate'));
def('markdown-to-word','blue',conv('md','slate','w','blue'));
def('word-to-html','blue',conv('w','blue','code','slate'));
def('word-to-markdown','blue',conv('w','blue','md','slate'));
def('translate-document','blue',sheet(19,3,25,29,{f:6,c:'p2'})+MARK.A(34,11.6,10.5)+sheet(4,19,25,26,{f:6})+MARK.ain(16.6,32,13)+CARR+pa(`M8.5 14.5v-2a4 4 0 0 1 4-4h1.6${head(14.4,8.5,0)}`,'o'));
def('document-convert','blue',D()+ph('arrows-clockwise',24,26,19,'a',{w:'bold'})+'');
def('latex-to-word','blue',conv('tex','slate','w','blue'));
def('word-to-latex','blue',conv('w','blue','tex','slate'));
def('txt-to-html','slate',conv('txt','slate','code','blue'));

// OCR
def('ocr-image','orange',corners()+pic(10,10,28,28,{r:4})+rc(8,25.5,15,14.5,4,'b')+T('T',15.5,32.8,10,'bt'));
def('ocr-pdf','orange',corners()+sheet(13,8,22,32,{f:6})+T('ع',24,19.5,12,'f','ar')+lines(31,[29.5,34.5],[14,9])+rc(5.5,23.4,37,2.4,1.2,'a'));
def('ocr-pdf-server','orange',sheet(21,3,20,26,{f:5.5,c:'p2'})+sheet(14,8,22,30,{f:6})+T('ع',25,19,11.5,'f','ar')+lines(32,[28.5,33],[14,9])+ci(12.5,34.5,9,'ch')+ph('hard-drives',12.5,34.5,12,'cg')+pa('M33 44H41.5a2.5 2.5 0 0 0 2.5-2.5V35','o'));

// Office
def('invoice-maker','amber',pa('M10 7.5a3.5 3.5 0 0 1 3.5-3.5h21a3.5 3.5 0 0 1 3.5 3.5V44l-4.67-3-4.67 3L24 41l-4.67 3-4.67-3L10 44Z','p')+lines(33.5,[12,17.5],[19,13])+ln(14.5,24,33.5,24,'l2',' stroke-dasharray="1.5 3"')+rc(14.5,28.5,9,5.6,1.8,'a')+ln(27.5,31.3,33.5,31.3));
def('tafqeet','amber',rc(5,5,38,15,4.5,'p')+T('123',24,12.6,10.5)+arr(24,22.5,24,28.2,'o',2.8)+rc(5,30,38,13,4.5,'p')+pa('M10 36.5h6.5M19.5 36.5h9M31.5 36.5h6.5','al w3'));
def('hijri-date','green',rc(6,8,36,35,5.5,'p')+pa('M6 13.5a5.5 5.5 0 0 1 5.5-5.5h25a5.5 5.5 0 0 1 5.5 5.5V18H6Z','a')+rc(6,8,36,35,5.5,'p nf')+pa('M15 4.5v6M33 4.5v6','o w2')+ph('moon',24.5,30.5,17,'f',{rot:-20}));
def('arabic-text','ink',rc(5,5,38,38,8.5,'p')+T('ض',25.5,24,23,'f','ar')+ln(11.5,14,11.5,34,'al w2'));
def('vat-calculator','amber',rc(10,4,28,40,5.5,'p')+rc(14.5,8.5,19,10,2.4,'fl')+T('%',24,13.6,8)+rc(14.5,23,4.6,4.6,1.5,'f')+rc(21.7,23,4.6,4.6,1.5,'f')+rc(28.9,23,4.6,4.6,1.5,'f')+rc(14.5,31,4.6,4.6,1.5,'f')+rc(21.7,31,11.8,4.6,1.6,'a'));
const finder=(x,y,s)=>rc(x,y,s,s,s*.26,'l w2')+rc(x+s*.32,y+s*.32,s*.36,s*.36,s*.09,'f');
def('qr-code','slate',rc(4,4,40,40,7.5,'p')+finder(10,10,11.5)+finder(26.5,10,11.5)+finder(10,26.5,11.5)+rc(26.5,26.5,4.4,4.4,1.1,'f')+rc(33.6,26.5,4.4,4.4,1.1,'a')+rc(30,30.2,0,0,0,'f')+rc(26.5,33.6,4.4,4.4,1.1,'a')+rc(33.6,33.6,4.4,4.4,1.1,'f'));
def('read-qr','slate',corners()+rc(10.5,10.5,27,27,5,'p')+finder(14.5,14.5,7.6)+finder(25.9,14.5,7.6)+finder(14.5,25.9,7.6)+rc(26.4,26.4,3,3,.8,'f')+rc(30.5,30.5,3,3,.8,'f')+rc(3.5,22.8,41,2.4,1.2,'oa'));
def('barcode','slate',rc(4,8,40,32,5.5,'p')+[[10,2.2],[14.2,1.2],[17.4,3],[22.4,1.2],[25.4,2.2],[29.6,1.2],[32.6,3],[36.8,1.4]].map(([x,w],i)=>rc(x,14,w,i===0||i===7?20:16,.5,'f')).join('')+ln(14.5,33.5,33.5,33.5,'l2',' stroke-dasharray="1.5 3"'));

// Files
def('password-generator','slate',rc(4,13,40,19,6,'p')+ci(35.5,22.5,2.5,'f')+ci(28,22.5,2.5,'f')+ci(20.5,22.5,2.5,'f')+ln(13,18,13,27,'al w2')+ph('key',15,36,19,'a',{halo:true}));
const zipper=(x,y0,n)=>{let s='';for(let i=0;i<n;i++)s+=rc(i%2?x:x-3.4,y0+i*3.4,3.4,2.2,.7,'f');return s};
def('create-zip','slate',ftype(DX()+zipper(29,7.5,5)+rc(25.1,24.5,6.2,8,2,'a'),'ZIP',{y:31}));
def('extract-zip','slate',sheet(20,4,23,34,{f:6,c:'p2'})+zipper(33.2,7.5,5)+rc(29.3,24.5,6.2,7.5,2,'a')+sheet(4,23,17,21,{f:5})+lines(17,[32,36.5,41],[9,9,5.5])+arr(26,31,22,35,'o',0)+pa(`M25.5 41.5h3a4 4 0 0 0 4-4${''}`,'o nd')+'');
def('batch-rename','slate',rc(5,6,38,13.5,4.5,'p2')+ln(22,12.75,37,12.75,'l2')+arr(24,22,24,26.6,'o',2.8)+rc(5,29,38,13.5,4.5,'p')+ln(23,35.75,37,35.75,'l')+ln(19,32.5,19,39,'al w2')+ph('pencil-simple',11.5,35.75,9.5,'a'));

// Media
const VB=(label)=>ftype(vid(8,5,36,29),label,{y:28});
def('video-to-mp4','rose',VB('MP4'));
def('video-to-webm','rose',rc(8,5,36,29,5.5,'p')+ln(8,12.5,44,12.5)+ci(39.6,8.8,1.1,'f')+ci(36,8.8,1.1,'f')+pa('M24 16.2l6.4 3.9-6.4 3.9Z','f rj')+badge('WEBM',3,28));
def('compress-video','rose',vid(10,12,28,24)+arr(3.5,5.5,8.5,10.5)+arr(44.5,42.5,39.5,37.5)+arr(44.5,5.5,39.5,10.5)+arr(3.5,42.5,8.5,37.5));
def('video-to-mp3','rose',vid(9,5,35,27)+ci(14,34,9.5,'ch')+ph('music-notes',13.6,34,13,'cg'));
def('convert-audio','rose',[[7,10],[13.8,20],[20.6,32],[27.4,16],[34.2,25],[41,11]].map(([x,h],i)=>rc(x-1.9,24-h/2,3.8,h,1.9,i%2?'oa':'of')).join(''));
def('trim-media','rose',rc(3,13,42,17,4.5,'p2')+rc(13,13,22,17,0,'p')+pa('M7 17.5v0M7 25.5v0M41 17.5v0M41 25.5v0','l2 w3')+pa('M20.8 18l6.8 3.5-6.8 3.5Z','f rj')+pa('M13 8.5v26M35 8.5v26','o w3')+ph('scissors',24,39.5,13,'of',{rot:-90}));
def('mute-video','rose',vid(9,5,35,27)+ci(14,34,9.5,'ch')+ph('speaker-simple-x',14,34,13,'cg'));
def('rotate-video','rose',vid(12,14,24,20,{r:4.5})+arc(24,24,20,-66,4)+arc(24,24,20,114,184));
def('video-to-gif','rose',rc(13,3,36,29,5.5,'p2')+rc(8,7,36,29,5.5,'p')+pa('M22.5 15.5l8 5.5-8 5.5Z','f rj')+badge('GIF',3,28));
def('media-convert','rose',vid(4,6,27,22,{r:4.5})+ci(33.5,33,10.5,'p')+ph('music-notes',33.5,33,13,'f')+pa(`M36 9h2.5a4 4 0 0 1 4 4v3.5${head(42.5,17,Math.PI/2)}`,'o')+pa(`M17.5 41.5H12a4 4 0 0 1-4-4V34${head(8,33.4,-Math.PI/2)}`,'o'));

// E-books
def('ebook-convert','brown',book(10,5,28,38)+ph('arrows-clockwise',22,27.5,15,'f',{w:'bold'}));
def('epub-to-pdf','brown',conv('book','brown','pdf','red'));
def('pdf-to-epub','brown',conv('pdf','red','book','brown'));
def('mobi-to-epub','brown',rc(13,3,24,42,5,'p')+rc(17,7.5,16,20,1.6,'fl')+lines(30.5,[12,16,20],[11,11,7],'l')+ci(25,39.5,1.6,'f')+badge('EPUB',3,27.5));

/* ---------- check coverage ---------- */
const ids=cfg.tools.map(t=>t.id);
const miss=ids.filter(i=>!I[i]),extra=Object.keys(I).filter(i=>!ids.includes(i));
if(miss.length||extra.length){console.error('MISSING',miss,'EXTRA',extra);process.exit(1)}

/* ---------- colours ---------- */
function oklch(L,C,h){const a=C*Math.cos(h*Math.PI/180),b=C*Math.sin(h*Math.PI/180);
  const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;
  const lin=[4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s];
  return '#'+lin.map(v=>{v=Math.max(0,Math.min(1,v));v=v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055;return Math.round(v*255).toString(16).padStart(2,'0')}).join('')}
const HUES={red:[27,1],amber:[62,.92],green:[152,.82],teal:[200,.8],blue:[252,.95],orange:[44,1],rose:[358,.95],slate:[255,.36],ink:[236,.72],brown:[48,.55]};
function tones(h,k,dark){ // returns css custom props
  const o={};
  if(!dark){o.m=oklch(.64,.175*k,h);o.d=oklch(.46,.16*k,h);o.t=oklch(.965,.026*k,h);o.s=oklch(.885,.07*k,h);o.l2=oklch(.76,.09*k,h);o.x=oklch(.33,.11*k,h);o.g1=oklch(.69,.16*k,h);o.g2=oklch(.61,.175*k,h)}
  else{o.m=oklch(.72,.15*k,h);o.d=oklch(.86,.08*k,h);o.t=oklch(.30,.05*k,h);o.s=oklch(.42,.08*k,h);o.l2=oklch(.56,.09*k,h);o.x=oklch(.30,.10*k,h);o.g1=oklch(.66,.15*k,h);o.g2=oklch(.56,.165*k,h)}
  return o}
const hueCss=(dark)=>Object.entries(HUES).map(([n,[h,k]])=>{const t=tones(h,k,dark);return `.h-${n}{--m:${t.m};--d:${t.d};--t:${t.t};--s:${t.s};--l2:${t.l2};--x:${t.x}}`}).join('\n');
const tileCss=(dark)=>Object.entries(HUES).map(([n,[h,k]])=>{const t=tones(h,k,dark);return `.tile-${n}{--g1:${t.g1};--g2:${t.g2}}`}).join('\n');
const BASE=`.ic{fill:none;stroke:none;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.75}
.ic .w2{stroke-width:2.1}.ic .w3{stroke-width:2.5}.ic .dash{stroke-dasharray:2.6 3.4}.ic .rj{stroke-width:1.2}.ic .nf{fill:none!important}.ic .ns{stroke:none!important}.ic .nd{stroke-dasharray:none}`;
const SKIN1=`.c1 .p{fill:var(--t);stroke:var(--d)}.c1 .p2{fill:var(--ibg);stroke:var(--d)}.c1 .fl{fill:var(--s);stroke:var(--d)}
.c1 .l,.c1 .o{stroke:var(--d)}.c1 .l2{stroke:var(--l2)}.c1 .f,.c1 .of{fill:var(--d)}.c1 .f.rj{stroke:var(--d)}.c1 .fl.rj{stroke:var(--d)}.c1 .tf{fill:var(--s)}
.c1 .a,.c1 .oa{fill:var(--m)}.c1 .a.rj{stroke:var(--m)}.c1 .al{stroke:var(--m)}.c1 path.oa,.c1 .oa.w3{fill:none;stroke:var(--m)}.c1 rect.oa{fill:var(--m);stroke:none}
.c1 .b{fill:var(--m);stroke:var(--ibg);stroke-width:1.5}.c1 .bt,.c1 .cg{fill:#fff}.c1 .w{fill:var(--ibg)}
.c1 .ch{fill:var(--m);stroke:var(--ibg);stroke-width:1.75}.c1 .chl{stroke:#fff;stroke-width:1.75}.c1 .hl{stroke:var(--ibg)}
`;
const SKIN2=`.c2 .p{fill:#fff;stroke:var(--tile);stroke-width:1.5}.c2 .p2{fill:var(--p2);stroke:var(--tile);stroke-width:1.5}.c2 .fl{fill:var(--s)}
.c2 .l{stroke:var(--d)}.c2 .l2{stroke:var(--l2)}.c2 .o{stroke:#fff}.c2 .f{fill:var(--d)}.c2 .f.rj{stroke:var(--d)}.c2 .of{fill:#fff}.c2 .tf{fill:var(--s)}
.c2 .a{fill:var(--x)}.c2 .a.rj{stroke:var(--x)}.c2 .al{stroke:var(--m)}.c2 .oa{fill:#fff}.c2 path.oa,.c2 .oa.w3{fill:none;stroke:#fff}.c2 rect.oa{fill:#fff;stroke:none}
.c2 .b{fill:var(--x);stroke:var(--tile);stroke-width:1.5}.c2 .bt,.c2 .cg{fill:#fff}.c2 .w{fill:#fff}
.c2 .ch{fill:var(--x);stroke:var(--tile);stroke-width:1.75}.c2 .chl{stroke:#fff;stroke-width:1.75}.c2 .hl{stroke:var(--tile)}
`;
const DEFS=`<pattern id="ck1" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="4.5" height="4.5" fill="var(--s)"/><rect x="4.5" y="4.5" width="4.5" height="4.5" fill="var(--s)"/></pattern><pattern id="ck2" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="4.5" height="4.5" fill="var(--s)"/><rect x="4.5" y="4.5" width="4.5" height="4.5" fill="var(--s)"/></pattern>`;
const needsDefs=b=>/class="ck"/.test(b);

/* ---------- output ---------- */
const OUT={css:BASE+'\n'+hueCss(false)+'\n'+SKIN2,defs:DEFS,icons:{}};
for(const [id,{hue,body}] of Object.entries(I)){const t=tones(...HUES[hue],false);OUT.icons[id]={hue,g1:t.g1,g2:t.g2,body}}
OUT.hues=Object.fromEntries(Object.entries(HUES).map(([n,[h,k]])=>[n,{light:tones(h,k,false),dark:tones(h,k,true),h,k}]));
fs.writeFileSync(__dirname+'/icons-src.json',JSON.stringify(OUT));console.log('icons',Object.keys(I).length);
