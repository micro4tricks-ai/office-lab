"""Scanner fixtures, step 2: python make_photos.py <folder with page.png> (Pillow + numpy).

Drawn "photos" of one page with KNOWN corners, four of each hard case. They are made, not taken:
they test that nothing breaks; how the finder does on real photos is measured by scan-bench.test.ts.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src = Image.open(Path(sys.argv[1]) / "page.png").convert("RGB")
out = Path(__file__).parent
W, H = 960, 1280
rng = np.random.default_rng(7)


def wood(base, strength):
    y, x = np.mgrid[0:H, 0:W].astype(float)
    a = rng.uniform(-0.4, 0.4)
    v = np.sin((x * np.cos(a) + y * np.sin(a)) / rng.uniform(5, 9) + 3 * np.sin(y / 170 + rng.uniform(0, 6))) * 0.5
    v += np.sin(x / 61 + rng.uniform(0, 6)) * 0.5
    return np.clip(np.array(base)[None, None, :] * (1 + strength * v[..., None]), 0, 255)


def plain(base, spread):
    n = Image.fromarray(rng.integers(0, 255, (H // 8, W // 8), dtype=np.uint8)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(14))
    return np.clip(np.array(base, float)[None, None, :] + (np.asarray(n, float)[..., None] - 127) * spread, 0, 255)


def corners(tilt, depth):
    """A page of A4's shape, turned by `tilt` degrees, leaning away by `depth`."""
    w = W * rng.uniform(0.6, 0.7)
    h = w * 297 / 210
    r = np.radians(tilt)
    pts = np.array([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]])
    pts = pts @ np.array([[np.cos(r), np.sin(r)], [-np.sin(r), np.cos(r)]])
    k = 1 / (1 - depth * pts[:, 1] / H)
    pts = pts * k[:, None]
    pts = pts + [W / 2 + rng.uniform(-20, 20), H / 2 + rng.uniform(-20, 20)]
    inside = (pts > 14).all() and (pts[:, 0] < W - 14).all() and (pts[:, 1] < H - 14).all()
    return pts if inside else corners(tilt, depth * 0.8)


def coeffs(quad):
    a, b = [], []
    for (x, y), (u, v) in zip(quad, [(0, 0), (src.width, 0), (src.width, src.height), (0, src.height)]):
        a += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        b += [u, v]
    return np.linalg.solve(np.array(a), np.array(b))


def shot(desk, quad, light, paper=1.0, noise=3.0, blur=0.6, edge=0.55):
    mask = Image.new("L", (W * 2, H * 2))
    ImageDraw.Draw(mask).polygon([(x * 2, y * 2) for x, y in quad], fill=255)
    mask = mask.resize((W, H), Image.LANCZOS)
    # The thin shadow a sheet throws on the desk.
    drop = np.asarray(mask.filter(ImageFilter.GaussianBlur(7)), float) / 255
    drop = np.roll(drop, (5, 4), (0, 1))[..., None]
    m = np.asarray(mask, float)[..., None] / 255
    page = np.asarray(src.transform((W, H), Image.PERSPECTIVE, coeffs(quad), Image.BICUBIC), float) * np.array([0.97, 0.96, 0.93]) * paper
    img = desk * (1 - edge * drop * (1 - m)) * (1 - m) + page * m
    img = np.clip(img * light, 0, 255)
    img = np.asarray(Image.fromarray(img.astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur)), float)
    return Image.fromarray(np.clip(img + rng.normal(0, noise, img.shape), 0, 255).astype(np.uint8))


y, x = np.mgrid[0:H, 0:W].astype(float)


def even():
    return (0.92 + 0.08 * (x / W if rng.random() < 0.5 else 1 - y / H))[..., None]


def shadow():
    """The photographer's own shadow: a soft edge across the page."""
    a = rng.uniform(-0.7, 0.7)
    d = (x - W * rng.uniform(0.4, 0.6)) * np.cos(a) + (y - H / 2) * np.sin(a)
    return (1 - 0.5 / (1 + np.exp(-d / 18)))[..., None]


CASES = {
    "tilted": lambda: shot(wood([150, 108, 70], 0.16), corners(rng.choice([-1, 1]) * rng.uniform(12, 24), rng.uniform(0.25, 0.45)), even()),
    "shadow": lambda: shot(wood([160, 122, 84], 0.14), corners(rng.uniform(-6, 6), rng.uniform(0.05, 0.2)), shadow()),
    "lowlight": lambda: shot(wood([120, 88, 62], 0.14), corners(rng.uniform(-8, 8), rng.uniform(0.05, 0.25)), even() * 0.3, noise=7, blur=0.9),
    "darktable": lambda: shot(plain([38, 36, 40], 0.12), corners(rng.uniform(-8, 8), rng.uniform(0.05, 0.3)), even()),
    "white": lambda: shot(plain([233, 231, 226], 0.05), corners(rng.uniform(-8, 8), rng.uniform(0.05, 0.2)), even(), edge=0.16),
}
truth = {}
for name, make in CASES.items():
    for i in range(1, 5):
        keep = {}
        real = shot

        def shot(desk, quad, *a, **k):  # noqa: F811  remember the corners of the photo being made
            keep["q"] = quad
            return real(desk, quad, *a, **k)

        img = make()
        shot = real
        img.save(out / f"{name}-{i}.jpg", "JPEG", quality=82)
        truth[f"{name}-{i}.jpg"] = [{"x": round(float(px), 1), "y": round(float(py), 1)} for px, py in keep["q"]]
(out / "corners.json").write_text(json.dumps(truth, indent="\t") + "\n", encoding="utf8")
print(len(truth), "photos")
