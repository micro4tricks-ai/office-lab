# Looks into saved files: PDF (pages, text, picture colour), DOCX, JPG/PNG, ZIP.
import sys, zipfile, io, os
import fitz
from PIL import Image, ImageStat

def pdf(path):
    try:
        d = fitz.open(path)
    except Exception as e:
        print('  NOT A PDF:', e); return
    print(f'  pdf pages={d.page_count} encrypted={d.is_encrypted} needs_pass={d.needs_pass}')
    if d.needs_pass: return
    for i, pg in enumerate(d):
        if i >= 14: print('  ...'); break
        txt = pg.get_text().strip().replace('\n', ' ')
        imgs = pg.get_images(full=True)
        info = ''
        if imgs:
            try:
                pix = fitz.Pixmap(d, imgs[0][0])
                if pix.n - pix.alpha >= 4: pix = fitz.Pixmap(fitz.csRGB, pix)
                im = Image.frombytes('RGB' if pix.n - pix.alpha == 3 else 'L', (pix.width, pix.height), pix.samples if not pix.alpha else fitz.Pixmap(pix, 0).samples)
                hsv = im.convert('RGB').convert('HSV'); sat = ImageStat.Stat(hsv).mean[1]
                g = im.convert('L'); h = g.histogram(); tot = sum(h); ext = (sum(h[:40]) + sum(h[216:])) / tot
                info = f'img {pix.width}x{pix.height} mode={im.mode} sat={sat:.1f} extremes={ext:.2f} mean={ImageStat.Stat(g).mean[0]:.0f}'
            except Exception as e:
                info = f'img err {e}'
        print(f'  p{i+1} {round(pg.rect.width)}x{round(pg.rect.height)} rot={pg.rotation} imgs={len(imgs)} {info} text[{len(txt)}]={txt[:70]!r}')

def docx(path):
    try:
        z = zipfile.ZipFile(path)
    except Exception as e:
        print('  NOT A DOCX/ZIP:', e); return
    names = z.namelist()
    if 'word/document.xml' in names:
        import re
        x = z.read('word/document.xml').decode('utf8')
        t = ' '.join(re.findall(r'<w:t[^>]*>([^<]*)</w:t>', x))
        ar = sum(1 for c in t if '\u0600' <= c <= '\u06ff')
        print(f'  docx parts={len(names)} media={[n for n in names if "media" in n][:5]} text chars={len(t)} arabic={ar} rtl={"w:bidi" in x or "w:rtl" in x}: {t[:160]!r}')
    else:
        print(f'  zip entries={len(names)}: {names[:25]}')

def img(path):
    try:
        im = Image.open(path); im.load(); print(f'  image {im.format} {im.size} mode={im.mode}')
    except Exception as e:
        print('  NOT AN IMAGE:', e)

for p in sys.argv[1:]:
    if not os.path.exists(p): print(p, 'MISSING'); continue
    head = open(p, 'rb').read(8)
    print(os.path.basename(p), os.path.getsize(p), 'bytes', head[:5])
    e = p.lower().rsplit('.', 1)[-1]
    if head.startswith(b'%PDF'): pdf(p)
    elif head.startswith(b'PK'): docx(p)
    elif e in ('jpg', 'jpeg', 'png', 'webp', 'avif'): img(p)
    elif e in ('txt', 'md', 'csv', 'html'):
        t = open(p, encoding='utf8', errors='replace').read(); print(f'  text chars={len(t)}: {t[:200]!r}')
    else: print('  (unknown kind)')
