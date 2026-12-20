"""Prepares a sample of SmartDoc 2015 challenge 1 for tests/unit/scan-bench.test.ts.

Get frames.tar.gz from https://github.com/jchazalon/smartdoc15-ch1-dataset/releases (CC BY 4.0), unpack
it, then: python scripts/scan-bench.py <unpacked folder> <output folder> [every Nth frame] [first]
"""
import csv, gzip, json, sys
from pathlib import Path
from PIL import Image

src, out = Path(sys.argv[1]), Path(sys.argv[2])
every = int(sys.argv[3]) if len(sys.argv) > 3 else 50
first = int(sys.argv[4]) if len(sys.argv) > 4 else 0
meta = next(src.rglob("metadata.csv.gz"))
out.mkdir(parents=True, exist_ok=True)
rows = list(csv.DictReader(gzip.open(meta, "rt")))
W, items = 960, []
for r in rows[first::every]:
    im = Image.open(meta.parent / r["image_path"]).convert("RGBA")
    k = W / im.width
    im = im.resize((W, round(im.height * k)), Image.BILINEAR)
    name = r["image_path"].replace("/", "_") + ".rgba"
    (out / name).write_bytes(im.tobytes())
    quad = [{"x": float(r[f"{c}_x"]) * k, "y": float(r[f"{c}_y"]) * k} for c in ("tl", "tr", "br", "bl")]
    items.append({"file": name, "bg": r["bg_name"], "w": im.width, "h": im.height, "quad": quad})
(out / "list.json").write_text(json.dumps(items))
print(len(items), "frames", rows[0].keys())
