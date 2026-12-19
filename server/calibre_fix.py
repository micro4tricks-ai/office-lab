"""Run once while the image is built, right after calibre is installed.

Debian's calibre 8.5.0 (+deb13u3) calls is_existing_subpath() in its EPUB reader without defining it,
so every EPUB with scrambled fonts (common, and no copy protection) fails as "DRM". This adds the
missing function. A calibre that has it, or no longer calls it, is left alone."""

import sys

PATH = "/usr/lib/calibre/calibre/ebooks/conversion/plugins/epub_input.py"
NAME = "is_existing_subpath"
CODE = f'''

def {NAME}(path, base):
    """An existing file inside base: a book can't point at files outside it."""
    path, base = os.path.realpath(path), os.path.realpath(base)
    return path.startswith(base + os.sep) and os.path.isfile(path)
'''

path = sys.argv[1] if len(sys.argv) > 1 else PATH
with open(path, encoding="utf-8") as f:
    source = f.read()
calls = f"{NAME}(" in source
defined = f"def {NAME}(" in source or any(
    NAME in line and "import" in line for line in source.splitlines()
)
if calls and not defined:
    with open(path, "a", encoding="utf-8") as f:
        f.write(CODE)
    print("calibre: added", NAME)
else:
    print("calibre: nothing to fix")
