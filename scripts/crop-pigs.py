#!/usr/bin/env python3
"""Cut the 31 pig avatars out of the two ChatGPT sheets, unchanged (no redrawing, no recoloring).

Usage:  python3 scripts/crop-pigs.py SHEET_26_PIGS.png SHEET_5_PINK_PIGS.png
Writes: public/pigs/pig-01.webp ... pig-31.webp (320x320, pig centered on black) and public/pigs.js

Sheet 1: 5 rows (5,5,5,5,6 = 26 pigs). Sheet 2: 2 rows (3,2 = 5 pigs).
How: rows and pigs are found from the dark gaps; each tile's thin gray frame is found as a 1-2 px gray line with
black on both sides (a pig never looks like that); everything inside the frame is kept as drawn, the frame and its
rounded corners are erased (gray pixels only), and anything that spills over the top of the frame (a crown, braids)
stays with its pig. Then the pig is centered on black.
"""
import sys, os, json
from PIL import Image, ImageOps

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'public', 'pigs')
dark = lambda c: max(c) < 22
lit = lambda c, lo=22: max(c) > lo and max(c) - min(c) < 30   # gray (frame-colored) pixel
frameish = lambda c: 8 < max(c) < 200 and max(c) - min(c) < 45  # frame or its tinted glow (never a bright pig part)


def runs(flags, min_len):
    out, start = [], None
    for i, f in enumerate(flags + [False]):
        if f and start is None: start = i
        elif not f and start is not None:
            if i - start >= min_len: out.append((start, i - 1))
            start = None
    return out


def bands(img):
    """Rows of tiles, then each pig's x-extent within its row, from the dark gaps between them."""
    g = img.convert('L'); W, H = g.size; px = g.load(); on = lambda v: v > 24
    def split(counts, min_len):
        return runs([c >= max(3, 0.06 * max(counts)) for c in counts], min_len)
    rows = split([sum(1 for x in range(0, W, 2) if on(px[x, y])) for y in range(H)], H // 12)
    return [((y0, y1), split([sum(1 for y in range(y0, y1 + 1, 2) if on(px[x, y])) for x in range(W)], W // 14)) for y0, y1 in rows]


def peaks(counts, need):
    return [i for i, c in enumerate(counts) if c > need and c >= max(counts[max(0, i - 2):i + 3])]


def frames(img, found):
    """For each pig: its tile frame (L, T, R, B) and how far up its spill-over may reach."""
    p = img.load(); W, H = img.size; out = []
    for r, ((y0, y1), pigs) in enumerate(found):
        vc = [sum(1 for y in range(y0, y1 + 1) if lit(p[x, y]) and dark(p[max(0, x - 3), y]) and dark(p[min(W - 1, x + 3), y])) for x in range(W)]
        vl = peaks(vc, 0.4 * (y1 - y0))
        xa, xb = pigs[0][0], pigs[-1][1]
        ys = list(range(max(0, y0 - 30), min(H, y0 + 30)))
        hc = [sum(1 for x in range(xa, xb) if lit(p[x, y]) and dark(p[x, max(0, y - 3)]) and dark(p[x, min(H - 1, y + 3)])) for y in ys]
        T = ys[max(range(len(hc)), key=lambda i: hc[i])]
        B = y1                                    # the frame's bottom line is the last lit line of the row
        top = 0 if r == 0 else found[r - 1][0][1] + 3
        for x0, x1 in pigs:
            L = max((v for v in vl if v < x0), default=None); R = min((v for v in vl if v > x1), default=None)
            if L is None or R is None: raise SystemExit(f'could not find the frame around the pig at x={x0}..{x1}, y={y0}..{y1}')
            out.append((L, T, R, B, top))
    return out


def cut(img, fr, size=320, margin=0.07, e=5):
    L, T, R, B, top = fr
    tile = img.crop((L, top, R + 1, B + 1)); p = tile.load(); w, h = tile.size
    T -= top; B -= top; R -= L; L = 0; rad = int(0.16 * min(R, B - T)); band = 2 * rad
    corners = ((L + rad, T + rad, -1, -1), (R - rad, T + rad, 1, -1), (L + rad, B - rad, -1, 1), (R - rad, B - rad, 1, 1))
    for y in range(h):
        for x in range(w):
            c = p[x, y]; keep_x = L + e <= x <= R - e
            if keep_x and T + e <= y <= B - e:
                for cx, cy, sx, sy in corners:   # rounded corners: only the frame's arc and dim background live out there
                    if (x - cx) * sx > 0 and (y - cy) * sy > 0 and (x - cx) ** 2 + (y - cy) ** 2 > (rad - e) ** 2 and (frameish(c) or max(c) < 70):
                        p[x, y] = c = (0, 0, 0)
                # some tiles have a dim tinted backdrop that would show as a hard-edged box: fade only those dim
                # pixels to black towards the frame (the pig is far brighter and is never touched)
                d = min(x - L, R - x, y - T, B - y)
                if d < band and 0 < max(c) < 120:
                    f = max(0.0, (d - e) / (band - e)); p[x, y] = tuple(int(v * f) for v in c)
            elif keep_x and y < T + e:           # spill over the top (crown, braids); the frame line itself goes
                if frameish(c) or max(c) < 40: p[x, y] = (0, 0, 0)
            else:
                p[x, y] = (0, 0, 0)
    mask = tile.convert('L').point(lambda v: 255 if v > 30 else 0); box = mask.getbbox() or (0, 0, w, h)
    bw, bh = box[2] - box[0], box[3] - box[1]; side = int(max(bw, bh) * (1 + 2 * margin))
    sq = Image.new('RGB', (side, side), (0, 0, 0)); sq.paste(tile.crop(box), ((side - bw) // 2, (side - bh) // 2))
    return sq.resize((size, size), Image.LANCZOS)


def main(a, b):
    os.makedirs(OUT, exist_ok=True); n = 0; files = []
    for sheet_no, path in ((1, a), (2, b)):
        img = ImageOps.exif_transpose(Image.open(path)).convert('RGB'); found = bands(img)
        counts = [len(p) for _, p in found]; expect = [5, 5, 5, 5, 6] if sheet_no == 1 else [3, 2]
        if counts != expect: print(f'warning: {path}: found pigs per row {counts}, expected {expect} - check the output')
        for fr in frames(img, found):
            n += 1; name = f'pig-{n:02d}'; cut(img, fr).save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=86, method=6); files.append(name)
    with open(os.path.join(ROOT, 'public', 'pigs.js'), 'w') as f:
        f.write('/* The pig avatars (cut from the ChatGPT sheets by scripts/crop-pigs.py). */\n')
        f.write('window.VAULT_PIGS = ' + json.dumps({'list': files, 'urls': {k: f'pigs/{k}.webp' for k in files}}) + ';\n')
    print(f'Wrote {n} pigs to public/pigs/ and public/pigs.js')


if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
