#!/usr/bin/env python3
"""Cut the 31 pig avatars out of the two ChatGPT sheets, unchanged (no redrawing, no recoloring).

Usage:  python3 scripts/crop-pigs.py SHEET_25_PIGS.png SHEET_5_PINK_PIGS.png
Writes: public/pigs/pig-01.webp ... pig-31.webp (320x320, pig centered on black) and public/pigs.js

Sheet 1: 5 rows (5,5,5,5,6 = 26 pigs). Sheet 2: 2 rows (3,2 = 5 pigs). Tiles are found from the black gaps between
them; each tile's thin gray border and rounded corners are trimmed so they never show in an avatar.
"""
import sys, os, json
from PIL import Image, ImageOps

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'public', 'pigs')
def runs(flags, min_len, max_gap=3):
    """Contiguous True runs (tiny gaps bridged), at least min_len long."""
    out, start, gap = [], None, 0
    for i, f in enumerate(flags + [False] * (max_gap + 1)):
        if f:
            if start is None: start = i
            gap = 0; end = i
        elif start is not None:
            gap += 1
            if gap > max_gap:
                if end - start + 1 >= min_len: out.append((start, end))
                start = None
    return out


def tiles(img):
    """Find tiles from the pure-black gaps between them: rows of tiles first, then tiles within each row."""
    g = img.convert('L'); W, H = g.size; px = g.load(); on = lambda v: v > 24
    rows = runs([sum(1 for x in range(0, W, 2) if on(px[x, y])) >= 3 for y in range(H)], H // 12)
    found = []
    for y0, y1 in rows:
        cols = runs([sum(1 for y in range(y0, y1 + 1, 2) if on(px[x, y])) >= 3 for x in range(W)], W // 14)
        found.append([(x0, y0, x1, y1) for x0, x1 in cols])
    return found


def cut(img, box, size=320, inset=6):
    x0, y0, x1, y1 = box
    tile = img.crop((x0 + inset, y0 + inset, x1 - inset + 1, y1 - inset + 1)).convert('RGB')
    # blacken the leftover border and rounded corners (dim pixels only; the pig never touches the very edge)
    w, h = tile.size; p = tile.load(); band = 4; corner = 18
    for y in range(h):
        for x in range(w):
            edge = x < band or y < band or x >= w - band or y >= h - band
            near_corner = (x < corner or x >= w - corner) and (y < corner or y >= h - corner)
            if edge or near_corner:
                r, gg, b = p[x, y]
                if max(r, gg, b) < 150: p[x, y] = (0, 0, 0)
    side = max(w, h); sq = Image.new('RGB', (side, side), (0, 0, 0)); sq.paste(tile, ((side - w) // 2, (side - h) // 2))
    return sq.resize((size, size), Image.LANCZOS)


def main(a, b):
    os.makedirs(OUT, exist_ok=True); n = 0; files = []
    for sheet_no, path in ((1, a), (2, b)):
        img = Image.open(path); img = ImageOps.exif_transpose(img).convert('RGB'); found = tiles(img)
        counts = [len(r) for r in found]; expect = [5, 5, 5, 5, 6] if sheet_no == 1 else [3, 2]
        if counts != expect: print(f'warning: {path}: found tiles per row {counts}, expected {expect} - check the output contact sheet')
        for box in [b for r in found for b in r]:
            n += 1; name = f'pig-{n:02d}'; cut(img, box).save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=86, method=6); files.append(name)
    with open(os.path.join(ROOT, 'public', 'pigs.js'), 'w') as f:
        f.write('/* The 30 pig avatars (cut from the ChatGPT sheets by scripts/crop-pigs.py). */\n')
        f.write('window.VAULT_PIGS = ' + json.dumps({'list': files, 'urls': {k: f'pigs/{k}.webp' for k in files}}) + ';\n')
    print(f'Wrote {n} pigs to public/pigs/ and public/pigs.js')


if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
