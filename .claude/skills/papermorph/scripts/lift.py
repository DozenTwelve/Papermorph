#!/usr/bin/env python3
"""Figures, sets and lettering lifted out of a scanned book (a story book's own pictures, in ink or in colour), for paper puppets.

    uv run --with pillow --with numpy --with opencv-python-headless python lift.py MANIFEST.json [MORE.json ...]
        --pages books/<book>/pages --out site/<book>/img [--only NAME ...] [--sheet books/<book>/review/lift]
    ... lift.py grid PAGE.png OUT.jpg [--box X0,Y0,X1,Y1] [--step 100]     # a crop with a labelled grid, to read coordinates
    ... lift.py --selftest                                                 # both modes on a made-up page

Coordinates are page pixels of the page images in --pages (PNG named after the manifest's "page", e.g. p05.png); read
them off `grid` crops. Every picture is levelled: luminance at or above `levels[1]` becomes the book's paper colour
(scan stains and the next page's show-through drop out), at or below `levels[0]` its ink colour, in between a soft
ramp, so pieces from different pages and scans match.

"colour": true in the manifest keeps the page's own colours instead (a painted or colour-printed book; its line drawings
may be lifted in colour too, and keep their brown or blue ink). Each page's paper is measured (the commonest light
colour along its edges) and the whole page scaled so that it lands on the manifest's `paper`, washes and all; blank paper joined to the
page's edge is then made exactly `paper`, so it meets the sheet a set lies on without a seam. `ink` and `levels` do
nothing here, and a stain darker than the palest wash stays: `erase` it. A page with no blank paper to measure is
named and left as scanned; give its paper as "scanPaper": {"page_0007": [250, 240, 214]}. What else changes in colour:
  - a mask is judged by how far a colour is from paper, so "auto" still cuts a figure on blank paper, and "ink"
    lettering. On painted ground there is no paper round the figure for either to see, and the run says so: trace it
    with "mask": "poly", along the outside of its drawn outline.
  - a hole (`fill`, "under": "fill", and what a layer covers in the layers behind it) is continued from the picture
    round it, by copying small matching patches: hatching, planks and brickwork go on, a thing half covered does not
    get its other half drawn. It never copies from another layer or hole. Under a layer only a rim is drawn like that
    (2% of the page's height, more than a small parallax uncovers), the middle being a blur nobody sees; a `fill`
    is drawn whole, and one manifest entry with a dog half the page tall in it took a minute.
  - a `patch` picture is painted over the page image as scanned: it is levelled with its page's own paper.

The manifest (several may be given; later ones add to and replace entries of earlier ones):

    {"paper": [239, 232, 214], "ink": [30, 26, 22], "levels": [80, 190], "res": 2.5, "setRes": 2,
     "pieces": {
       "man": {"page": "p05", "scale": 0.5, "poly": [[x, y], ...], "mask": "auto", "close": 9,
               "anchor": [x, y],                                   the point a puppet is placed by (default bottom middle)
               "faces": -1,                                        the way the drawing looks (-1 left, 1 right), kept in cut.js
               "erase": [[[x, y], ...]],                           areas painted paper first (a stray cat, a word)
               "holes": [[[x, y], ...]],                           areas cut out of the silhouette (paper between an arm and the body)
               "shadow": 0.38,                                     the baked drop shadow's strength (0: none; "ink" pieces: 0);
                                                                   a piece with parts gets a shadow picture per part (sf),
                                                                   which cut.js draws under all the parts, each moving with its part
               "parts": {"legF": {"poly": [...], "cap": [...], "pivot": [x, y]}, ...},
                       or {"frac": [x0, y0, x1, y1], "capFrac": [...], "pivotFrac": [x, y]}: a box in fractions
                       of the figure's own box (0, 0 its top left, 1, 1 its bottom right), for small figures such as
                       a cat split into legF, legH, tail, head without reading coordinates; check the sheet
                       "under": "fill" keeps the body drawn behind a part (inpainted, or in colour continued), so an arm lifted off a coat
                       leaves no paper hole
               "order": ["legB", "legF", "body", "armF"]}},        draw order, back to front ("body" is what no part took)
     "sets": {
       "house": {"page": "p05", "box": [x0, y0, x1, y1], "world": [x, y, w], "erase": [...], "fill": [...],
                 "layers": [{"name": "band", "poly": [...], "k": 0.9}, ...], "base": {"name": "page", "k": 1}}}}

pieces: `scale` is world px per page px, by default 900 / the page's height, the scale of a set made of the whole page,
so a figure put back into its own page's set needs no resizing. `mask` "auto" (default) is the figure's silhouette: ink inside `poly` (a loose lasso round the figure), closed
by `close` page px so outlines seal, its holes filled, so the cream paper inside a coat or a face stays opaque and
the set never shows through. Use "poly" when the figure stands on a drawn background (the lasso is then the cut
line, so draw it tight), and "ink" for lettering and line work that should float with its paper transparent. A part
takes the silhouette inside its `poly`; `cap` is extra area it also copies while the body keeps it (the top of a leg
under the coat, so a swinging leg never opens a hole at the hip). Each piece is written as OUT/cut/<name>.webp, or
<name>-<part>.webp per part, at res pixels per world px (so a close-up at 2x stays sharp), and listed in OUT/cut/cut.js as window.CUT[name] =
{w, h, ax, ay, page, pa, sc, parts: [{n, f, x, y, w, h, px, py}]} in world px (page px times scale): x, y the part's box
from the piece's top left, px, py its pivot in the same frame, ax, ay the anchor (pa: the anchor in page px, sc: the
scale), so a figure can be put back exactly where it stood in its own page's set. A piece without parts has one part,
"body". A set's first layer carries `page` ({pages: [[name, width]], s, x0, y0, wx, wy}: world = w + (page - x0)·s),
for the same mapping from page px to the set's world px.

sets: `box` (page px) is cut from the page (a list of pages, e.g. ["p06", "p07"], are joined side by side first, so a
spread becomes one wide picture, and boxes then count from the left page) and placed at world [x, y] with width w
(default: fitted to the 900 px frame height and centred on 800). `erase` polygons are painted paper (hand lettering
on blank paper, a figure lifted out on blank paper); `fill` polygons are inpainted from their surroundings (a figure
lifted off a drawn background; a stand-in until a better patch exists). `pad` [x, y] world px of plain paper is added round
the base (default [300, 60]): a page is narrower than the frame, so the camera sees paper beyond its edges. A layer that
holds the box's whole edge (a plate's frame and margin) gets the same paper, so nothing behind it drifts into view outside. `patch` [{"file": "patch.png", "poly": [...]}]
pastes the given picture (same size as the page, or the spread) inside each polygon after the fill, for a hole an
image model has painted. Each layer is its polygon of the cleaned picture (transparent outside, its paper kept), and the base
is the rest, with plain paper where the layers were, or in colour the picture continued (so a layer that moves never shows
a hole; `keepUnder`: true keeps the drawing there instead, whose outline then shows twice as soon as the layer drifts); layers are written front of the base in the order listed. Writes OUT/sets/<set>/<layer>.webp and
-soft.webp at `res` px per world px, and merges the set into OUT/sets/sets.js (the paperCam manifest), keeping the
other sets. --sheet writes a contact sheet per run (pieces on grey, parts outlined, pivots and anchors marked), to
look at before using them: SHEET/pieces.jpg, or with --only SHEET/pieces-<names>.jpg, so a partial run leaves the
whole run's sheet as it was.

The run names what it could not do: a polygon outside its page, a part that took no ink, a piece whose silhouette is
much bigger than its ink (an outline that did not close: raise `close` or draw a tighter poly), an unknown page, and
for an auto mask: a silhouette that runs along its lasso (sky or ground hatching taken in, or a light figure on dark
ground, which auto cannot cut: there is no seed mask yet), and an outline left open (the silhouette nearly all ink
while a 4x `close` fills much paper: the figure would be see-through; there is no seal line yet), with the parts it is in.
A piece re-lifted with other parts has its old pictures removed, each named.
"""
import argparse, contextlib, hashlib, io, json, pathlib, re, sys, tempfile
try:
    import fcntl
except ImportError:   # Windows: no flock, so runs into one book are not serialised (said when it matters)
    fcntl = None
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import cv2


def grid(src, out, box, step):
    im = Image.open(src).convert('RGB')
    x0, y0, x1, y1 = box or (0, 0, im.width, im.height)
    im = im.crop((x0, y0, x1, y1)); k = 1600 / max(im.size);   # small crops are enlarged, for precise points
    im = im.resize((round(im.width * k), round(im.height * k)))
    d = ImageDraw.Draw(im)
    for v in range((x0 // step + 1) * step, x1, step):
        X = (v - x0) * k; d.line([(X, 0), (X, im.height)], fill=(230, 40, 40) if v % (step * 5) == 0 else (240, 140, 140), width=1)
        d.text((X + 2, 2), str(v), fill=(200, 0, 0))
    for v in range((y0 // step + 1) * step, y1, step):
        Y = (v - y0) * k; d.line([(0, Y), (im.width, Y)], fill=(40, 90, 230) if v % (step * 5) == 0 else (140, 160, 240), width=1)
        d.text((2, Y + 2), str(v), fill=(0, 0, 200))
    im.save(out, quality=85); print(out, im.size, f'1 px = {1 / k:.2f} page px')


class Book:
    def __init__(self, m, pages):
        self.paper = np.array(m.get('paper', [239, 232, 214]), float); self.ink = np.array(m.get('ink', [30, 26, 22]), float)
        self.levels = m.get('levels', [80, 190]); self.pages = pathlib.Path(pages); self.cache = {}
        self.colour = bool(m.get('colour', m.get('color', False))); self.scan_paper = m.get('scanPaper', {}); self.fix = {}   # page: (gain, where it is blank margin)
        self.blank = self.paper if self.colour else 255   # what an erased place is painted with
        if self.colour and ('levels' in m or any('levels' in e for k in ('pieces', 'sets') for e in m.get(k, {}).values())):
            print('WARNING "levels" does nothing in colour: the page is levelled by its paper', file=sys.stderr)

    def page(self, name):
        names = name if isinstance(name, list) else [name]
        key = '+'.join(names)
        if key not in self.cache:
            ims = []
            for n in names:
                f = self.pages / f'{n}.png'
                if not f.exists(): sys.exit(f'unknown page {n!r}: no {f}')
                ims.append(self.level(n, Image.open(f)) if self.colour else np.asarray(Image.open(f).convert('L'), float))
            h = min(i.shape[0] for i in ims)
            self.cache[key] = np.concatenate([i[:h] for i in ims], axis=1)
        return self.cache[key]

    def level(self, n, im):
        """A colour page scaled so that its paper is the book's, and its blank margin made exactly that."""
        a = np.asarray(im.convert('RGB'), float); h, w = a.shape[:2]
        scan = self.scan_paper.get(n)
        if scan is None:   # the commonest light colour along the page's edges
            e = max(4, round(min(h, w) * .04)); edge = np.concatenate([a[:e].reshape(-1, 3), a[-e:].reshape(-1, 3), a[e:-e, :e].reshape(-1, 3), a[e:-e, -e:].reshape(-1, 3)])
            scan, share = common_light(edge); inner, much = common_light(a[e:-e:3, e:-e:3].reshape(-1, 3)); why = ''
            if share < .2: why = 'its edges are dark or painted' if scan is None else f'the commonest light colour along its edges, {scan.astype(int).tolist()}, is only {share:.0%} of them'
            elif scan[0] - scan[1] > 40 or scan[0] - scan[2] > 100: why = f'its edges are {scan.astype(int).tolist()}, too strong a colour for paper'
            elif scan[1] > scan[0] + 4 or scan[2] > scan[1] + 4: why = f'its edges are {scan.astype(int).tolist()}, too green or blue for paper'
            elif much > .1 and (inner - scan) @ [.3, .59, .11] > 15: why = f'its edges are {scan.astype(int).tolist()}, but inside them a lot is lighter, {inner.astype(int).tolist()}'
            if why: scan = None
            if scan is None:
                print(f'WARNING page {n}: no blank paper to measure ({why}), so its colours are left as scanned; '
                      f'give its paper as "scanPaper": {{"{n}": [r, g, b]}}', file=sys.stderr)
                self.fix[n] = (np.ones(3), np.zeros((h, w), bool)); return a
        gain = self.paper / np.maximum(np.array(scan, float), 1)
        off = np.abs((a * gain).clip(0, 255) - self.paper).max(2)   # paper wanders by about 10 towards the page's edges,
        _, lab = cv2.connectedComponents((off < 14).astype(np.uint8))   # as much as the palest wash: so only paper joined to the edge is flattened
        rim = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
        self.fix[n] = (gain, np.isin(lab, rim[rim > 0]))
        return self.levelled(n, a)

    def levelled(self, n, a):
        gain, blank = self.fix[n]; a = (a * gain).clip(0, 255)
        return self.paper + (a - self.paper) * np.maximum(~blank, ((np.abs(a - self.paper).max(2) - 8) / 6).clip(0, 1))[..., None]

    def tone(self, px, levels=None):
        """page pixels -> ink amount t (0 paper, 1 ink); in colour, how far from paper they are."""
        if self.colour: return ((np.abs(px - self.paper).max(2) - 8) / 80).clip(0, 1)
        lo, hi = levels or self.levels
        return np.clip((hi - px) / (hi - lo), 0, 1) ** .85

    def rgb(self, t, px, float_ink=False):
        """the picture; float_ink: the ink alone, with the paper that shows through its soft edge taken out."""
        if not self.colour: return (self.paper[None, None] + (self.ink - self.paper)[None, None] * t[..., None]).clip(0, 255)
        if not float_ink: return px.copy()
        return (self.paper + (px - self.paper) / np.maximum(t, .1)[..., None]).clip(0, 255)

    def patch(self, S, W, H):
        """the patch pictures of a set, levelled as its page is."""
        for p in S.get('patch', []):
            im = Image.open(p['file'])
            if not self.colour:
                yield p['poly'], self.rgb(self.tone(np.asarray(im.convert('L').resize((W, H)), float), S.get('levels')), None); continue
            a = np.asarray(im.convert('RGB').resize((W, H)), float); x = 0
            for n in S['page'] if isinstance(S['page'], list) else [S['page']]:
                w = self.page(n).shape[1]; ph = self.fix[n][1].shape[0]; tall = np.pad(a[:, x:x + w], ((0, ph - H), (0, 0), (0, 0)))   # a spread is cut to its shorter page
                a[:, x:x + w] = self.levelled(n, tall)[:H]; x += w
            yield p['poly'], a


def common_light(px):
    """The commonest light colour of a list of pixels (in bins of 8, then the median round it), and its share of them."""
    light = px[px.min(1) > 120]
    if not len(light): return None, 0
    v, c = np.unique((light // 8) @ [1024, 32, 1], return_counts=True); top = int(v[c.argmax()])
    near = light[np.abs(light - (np.array([top // 1024, top // 32 % 32, top % 32]) * 8 + 4)).max(1) < 10]
    return np.median(near, 0), len(near) / len(px)


def carry_on(rgb, hole, avoid, name, rim=None):
    """Continue a colour picture into `hole` by copying the patches of it that best match what is already there, from
    outside `hole` and `avoid`; past `rim` px from the hole's edge (default: nowhere) only a blur. Says when there was nothing to copy."""
    out = rgb.clip(0, 255).astype(np.uint8); src = ~(hole | avoid)
    if not hole.any(): return out.astype(float)
    r = max(5, round(max(rgb.shape[:2]) / 190)); ys, xs = np.nonzero(hole); g = 5 * r; big = np.ones((2 * r + 1, 2 * r + 1), np.uint8)
    while True:   # as far out as the nearest whole patch to copy, or the whole page
        g *= 2; Y0, Y1, X0, X1 = max(0, ys.min() - g), ys.max() + g + 1, max(0, xs.min() - g), xs.max() + g + 1
        known = src[Y0:Y1, X0:X1].copy(); whole = cv2.erode(known.astype(np.uint8), big, borderValue=0).astype(bool)   # centres of patches to copy from
        if whole.any() or g > max(src.shape): break
    img, todo = out[Y0:Y1, X0:X1], hole[Y0:Y1, X0:X1].copy()   # img is a view of out
    h, w = todo.shape; q = (max(1, w // 4), max(1, h // 4))
    gap = cv2.dilate(cv2.resize((~known).astype(np.uint8), q, interpolation=cv2.INTER_NEAREST), np.ones((3, 3), np.uint8))
    if gap.all() and not whole.any():
        print(f'WARNING {name}: nothing round the hole to continue the picture from (it covers its whole layer or figure), so what was '
              'drawn there stays and will show double when something moves; draw the hole smaller or the layer larger, or give a "patch"', file=sys.stderr)
        return out.astype(float)
    if gap.all(): img[todo] = np.median(img[known], 0)   # a strip too thin for the blur, though not for a patch
    else: img[todo] = cv2.resize(cv2.inpaint(cv2.resize(img, q, interpolation=cv2.INTER_AREA), gap, 5, cv2.INPAINT_TELEA), (w, h))[todo]
    if rim: todo &= cv2.distanceTransform((~known).astype(np.uint8), cv2.DIST_L2, 5) <= rim
    stuck, wide = False, 2 * g
    while todo.any():
        front = todo & cv2.dilate(known.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
        sure = cv2.boxFilter(known.astype(np.float32), -1, (2 * r + 1, 2 * r + 1), borderType=cv2.BORDER_CONSTANT)
        ys, xs = np.nonzero(front); done = np.zeros_like(todo); moved = False
        for i in np.argsort(-sure[ys, xs], kind='stable'):   # best known first
            y, x = ys[i], xs[i]
            if done[y, x]: continue
            y0, y1, x0, x1 = max(0, y - r), min(h, y + r + 1), max(0, x - r), min(w, x + r + 1)
            a0, a1, b0, b1 = max(0, y - g), min(h, y + g + 1), max(0, x - g), min(w, x + g + 1)
            can = whole[a0 + y - y0:a1 - (y1 - y - 1), b0 + x - x0:b1 - (x1 - x - 1)]
            if not can.any(): continue
            k = known[y0:y1, x0:x1]   # compared at every other pixel: four times fewer, and hatching still lines up
            oy, ox = (0, 0) if can[::2, ::2].any() else np.argwhere(can)[0] % 2
            cost = cv2.matchTemplate(img[a0 + oy:a1:2, b0 + ox:b1:2].astype(np.float32), img[y0:y1:2, x0:x1:2].astype(np.float32), cv2.TM_SQDIFF, mask=np.repeat(k[::2, ::2, None], 3, 2).astype(np.float32))
            can = can[oy::2, ox::2]; ch, cw = min(can.shape[0], cost.shape[0]), min(can.shape[1], cost.shape[1])
            cost = np.where(can[:ch, :cw], cost[:ch, :cw], np.inf); j = np.unravel_index(np.argmin(cost), cost.shape)
            if not np.isfinite(cost[j]): continue
            sy, sx = a0 + oy + 2 * j[0], b0 + ox + 2 * j[1]
            new = todo[y0:y1, x0:x1] & ~k
            img[y0:y1, x0:x1][new] = img[sy:sy + y1 - y0, sx:sx + x1 - x0][new]
            known[y0:y1, x0:x1] |= new; todo[y0:y1, x0:x1] &= ~new; moved = True
            done[max(0, y - r + 3):y + r - 2, max(0, x - r + 3):x + r - 2] = True   # neighbours overlap by 6 px
        if moved: stuck = False; continue
        if stuck:
            print(f'WARNING {name}: {todo.sum()} px of the hole found nothing like them to copy and stay a blur', file=sys.stderr); break
        stuck, g = True, wide; whole = cv2.erode(known.astype(np.uint8), big, borderValue=0).astype(bool)   # out of reach of the page: look twice as far, and go on from what is filled
    return out.astype(float)


def grow(m, px): return cv2.dilate(m.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * px + 1, 2 * px + 1))).astype(bool)


def poly_mask(shape, poly, ox=0, oy=0):
    m = np.zeros(shape, np.uint8)
    if poly: cv2.fillPoly(m, [np.round(np.array(poly, float) - [ox, oy]).astype(np.int32)], 1)
    return m.astype(bool)


def check_poly(where, poly, W, H):
    p = np.array(poly, float)
    if p.ndim != 2 or len(p) < 3: sys.exit(f'{where}: a polygon needs 3 or more [x, y] points')
    if (p[:, 0] < -2).any() or (p[:, 1] < -2).any() or (p[:, 0] > W + 2).any() or (p[:, 1] > H + 2).any():
        print(f'WARNING {where}: polygon reaches outside the page ({W}x{H}); clipped', file=sys.stderr)


def silhouette(t, region, close, mode):
    if mode == 'poly': return region
    if mode == 'ink': return region & (t > 0.02)
    ink = ((t > 0.25) & region).astype(np.uint8)
    if close > 0:
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * close + 1, 2 * close + 1))
        ink = cv2.morphologyEx(ink, cv2.MORPH_CLOSE, k)
    # fill holes: everything not reachable from the border through non-ink
    inv = (1 - ink).astype(np.uint8); h, w = inv.shape
    pad = np.pad(inv, 1, constant_values=1); ff = np.zeros((h + 4, w + 4), np.uint8)
    cv2.floodFill(pad, ff, (0, 0), 2)
    filled = (pad[1:-1, 1:-1] != 2) & region
    n, lab, st, _ = cv2.connectedComponentsWithStats(filled.astype(np.uint8), 8)
    if n > 2:   # drop specks far smaller than the figure
        big = st[1:, cv2.CC_STAT_AREA].max()
        keep = [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] >= big * 0.02]
        filled = np.isin(lab, keep)
    return filled


def audit_auto(name, P, t, region, sil, x0, y0):
    """Say where an auto mask likely went wrong, naming the piece or part: the silhouette runs along the lasso (ink
    beyond the figure was taken in: sky or ground hatching, or a light figure on dark ground), or a much larger `close`
    fills much more paper (an outline left open, so the paper inside shows the set through). lift.py has no seal or seed
    option yet, so the way out is a tighter poly, holes, or "mask": "poly"."""
    edge = region & ~cv2.erode(region.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
    if edge.sum() and (sil & edge).sum() > 0.25 * edge.sum():
        dark = ((t > 0.25) & region).sum() / region.sum()
        why = 'a light figure on dark ground? (auto keeps the dark ground)' if dark > 0.6 else \
              'ink beyond the figure (sky, ground, a neighbour) was taken in'
        print(f'WARNING {name}: the silhouette runs along {(sil & edge).sum() / edge.sum():.0%} of its lasso: {why}; '
              f'draw the poly tighter there, or use "mask": "poly"', file=sys.stderr)
    # see-through: the silhouette is little more than its ink, and closing 4x wider gaps adds much paper inside it
    close = P.get('close', 9); big = 4 * close
    ink = sil & (t > 0.25)
    if sil.sum() > 200 and ink.sum() > 0.85 * sil.sum():
        wide = silhouette(t, region, big, 'auto'); added = wide & ~sil
        if added.sum() > 0.5 * sil.sum():
            parts = {pn: poly_mask(sil.shape, D['poly'], x0, y0) for pn, D in P.get('parts', {}).items() if 'poly' in D}
            where = [pn for pn, own in parts.items() if (added & own).sum() > 0.25 * max(1, (sil & own).sum())]
            print(f'WARNING {name}: an outline seems open{" (in " + ", ".join(where) + ")" if where else ""}: the '
                  f'silhouette is nearly all ink, and closing gaps of {big} px instead of {close} adds '
                  f'{added.sum() / sil.sum():.1f}x its area, so the paper inside would be see-through; raise "close", '
                  f'or trace it with "mask": "poly" (if it is a dark figure with open shapes, ignore this)', file=sys.stderr)


EDGE = 4   # page px: how far an outline's soft edge reaches past the polygon drawn along it


def audit_ground(name, mode, t, region):
    """In colour, say where a mask judged against blank paper has none round the figure to judge by."""
    edge = region & ~cv2.erode(region.astype(np.uint8), np.ones((5, 5), np.uint8), borderValue=0).astype(bool)
    painted = (t[edge] > 0.05).mean() if edge.any() else 0
    if painted > 0.25:
        print(f'WARNING {name}: {painted:.0%} of its lasso lies on painted ground, and "mask": "{mode}" can only tell a figure from blank paper: '
              + ('the paint round it comes along' if mode == 'ink' else 'it keeps whatever is dark or strong in colour, ground included, and drops what is pale, figure included')
              + '; trace the figure with "mask": "poly"', file=sys.stderr)


def lift_piece(book, name, P, res, out, sheet):
    page = book.page(P['page']).copy(); H, W = page.shape[:2]   # luminance, or in colour the levelled picture
    for e in P.get('erase', []): check_poly(f'{name} erase', e, W, H); page[poly_mask((H, W), e)] = book.blank
    poly = P.get('poly') or [[0, 0], [W, 0], [W, H], [0, H]]
    check_poly(f'{name} poly', poly, W, H)
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    x0, y0, x1, y1 = max(0, int(min(xs)) - 4), max(0, int(min(ys)) - 4), min(W, int(max(xs)) + 5), min(H, int(max(ys)) + 5)
    px = page[y0:y1, x0:x1]; t = book.tone(px, P.get('levels')); L = t   # L: the crop, for its shape
    region = poly_mask(L.shape, poly, x0, y0)
    mode = P.get('mask', 'auto')
    sil = silhouette(t, region, P.get('close', 9), mode)
    for h in P.get('holes', []): check_poly(f'{name} hole', h, W, H); sil &= ~poly_mask(L.shape, h, x0, y0)
    if book.colour and mode != 'poly': audit_ground(name, mode, t, region)
    if mode == 'auto':
        inked = ((t > 0.25) & region).sum()
        if inked and sil.sum() > 12 * inked:
            print(f'WARNING {name}: silhouette is {sil.sum() / inked:.0f}x its ink; an outline may not have closed '
                  f'(raise "close" or draw a tighter poly, or use "mask": "poly")', file=sys.stderr)
        audit_auto(name, P, t, region, sil, x0, y0)
    alpha = (t if mode == 'ink' else sil.astype(float)) * sil
    alpha = cv2.GaussianBlur(alpha.astype(np.float32), (3, 3), 0.7) if mode != 'ink' else alpha
    rgb = book.rgb(t, px, mode == 'ink')
    s = P.get('scale', 900 / H); px_per = s * res   # default: the scale of a set that fits its page to the frame's height
    parts_def = {pn: dict(D) for pn, D in P.get('parts', {}).items()}
    taken = np.zeros(L.shape, bool); parts = {}
    ys_, xs_ = np.nonzero(alpha > 0.05)
    if len(xs_):   # "frac" parts: boxes in fractions of the figure's own box, so a cat splits without reading coordinates
        fx0, fy0, fw, fh = x0 + xs_.min(), y0 + ys_.min(), xs_.max() - xs_.min() + 1, ys_.max() - ys_.min() + 1
        at = lambda u, v: [fx0 + u * fw, fy0 + v * fh]
        for pn, D in parts_def.items():
            if 'frac' in D:
                a0, b0, a1, b1 = D['frac']; D['poly'] = [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)]
            if 'capFrac' in D:
                a0, b0, a1, b1 = D['capFrac']; D['cap'] = [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)]
            if 'pivotFrac' in D: D['pivot'] = at(*D['pivotFrac'])
    for pn, D in parts_def.items():
        if 'poly' not in D: print(f'WARNING {name}.{pn}: no "poly" or "frac"; part skipped', file=sys.stderr); continue
        check_poly(f'{name}.{pn}', D['poly'], W, H)
        own = poly_mask(L.shape, D['poly'], x0, y0)
        cap = poly_mask(L.shape, D.get('cap'), x0, y0)
        # the part reaches 3 page px past its cut line, under or over the body, so the two never show a pale seam
        lap = cv2.dilate(own.astype(np.uint8), np.ones((7, 7), np.uint8)).astype(bool)
        a = alpha * (lap | cap)
        if a.sum() < 20: print(f'WARNING {name}.{pn}: the part took no ink (its poly misses the figure?)', file=sys.stderr)
        parts[pn] = (a, D.get('pivot'))
        taken |= own
    # "under": "fill" on a part keeps the body whole behind it, inpainted from the body round it, so an arm that swings
    # out leaves the coat behind it drawn instead of a hole of paper. A stand-in: on a hatched coat it is a grey smear
    # (woman5's bodice), so it suits a plain coat or a small lift; a hatched one wants a painted patch
    under = np.zeros(L.shape, bool)
    for pn, D in parts_def.items():
        if D.get('under') == 'fill' and 'poly' in D: under |= poly_mask(L.shape, D['poly'], x0, y0)
    body_rgb = rgb
    if under.any():
        m = (under & sil).astype(np.uint8)   # only under the part: the body round it keeps Gág's own pixels
        body_rgb = carry_on(rgb, grow(under, EDGE) & sil, ~sil | (taken & ~under), f'{name} ("under")') if book.colour else cv2.inpaint(rgb.astype(np.uint8), m, 9, cv2.INPAINT_TELEA).astype(float)
    parts['body'] = (alpha * ~(taken & ~under), P.get('pivot'))
    order = P.get('order') or ([n for n, D in parts_def.items() if D.get('cap')] + ['body'] + [n for n, D in parts_def.items() if not D.get('cap')])
    for n in parts:
        if n not in order: print(f'WARNING {name}: part {n} is not in "order"; drawn last', file=sys.stderr); order.append(n)
    ys_, xs_ = np.nonzero(alpha > 0.05)
    if not len(xs_): print(f'WARNING {name}: nothing lifted (empty silhouette)', file=sys.stderr); return None
    bx0, by0 = xs_.min(), ys_.min(); bw, bh = xs_.max() - bx0 + 1, ys_.max() - by0 + 1
    anc = P.get('anchor') or [x0 + bx0 + bw / 2, y0 + by0 + bh]
    entry = {'w': round(float(bw * s), 1), 'h': round(float(bh * s), 1), 'ax': round(float((anc[0] - x0 - bx0) * s), 1), 'ay': round(float((anc[1] - y0 - by0) * s), 1),
             'page': P['page'], 'pa': [round(float(anc[0]), 1), round(float(anc[1]), 1)], 'sc': s, 'parts': []}
    if 'faces' in P: entry['faces'] = P['faces']   # -1: drawn looking left (cut.js turns a walking crowd by it)
    (out / 'cut').mkdir(parents=True, exist_ok=True)
    one = len(parts) == 1
    shadow = P.get('shadow', 0.38 if mode != 'ink' else 0)
    for pn in order:
        a, piv = parts[pn]
        yy, xx = np.nonzero(a > 0.02)
        if not len(xx): continue
        cx0, cy0, cx1, cy1 = xx.min(), yy.min(), xx.max() + 1, yy.max() + 1
        src = body_rgb if pn == 'body' else rgb
        rgba = np.dstack([src[cy0:cy1, cx0:cx1], a[cy0:cy1, cx0:cx1] * 255]).astype(np.uint8)
        im = Image.fromarray(rgba, 'RGBA')
        im = im.resize((max(1, round(im.width * px_per)), max(1, round(im.height * px_per))), Image.LANCZOS)
        fn = f'{name}.webp' if one else f'{name}-{pn}.webp'
        sf = None
        if shadow:   # a soft drop shadow, as the paper filter gives a drawn piece
            pd = round(8 * res); size = (im.width + 2 * pd, im.height + 2 * pd)
            a8 = Image.new('L', size, 0); a8.paste(im.getchannel('A'), (pd + round(2.5 * res), pd + round(3.5 * res)))
            a8 = a8.filter(ImageFilter.GaussianBlur(2.2 * res)).point(lambda v: int(v * shadow))
            base = Image.new('RGBA', size, (42, 22, 8, 0)); base.putalpha(a8)
            cx0 -= pd / px_per; cy0 -= pd / px_per; cx1 += pd / px_per; cy1 += pd / px_per
            if one: base.alpha_composite(im, (pd, pd)); im = base
            else:   # each part's shadow is its own picture, drawn under every part (cut.js), so a cut edge never shows
                sf = f'{name}-{pn}-sh.webp'; base.save(out / 'cut' / sf, quality=80, method=6)
                im = base.copy(); im.putalpha(0); im.alpha_composite(Image.fromarray(rgba, 'RGBA').resize((im.width - 2 * pd, im.height - 2 * pd), Image.LANCZOS), (pd, pd))
        im.save(out / 'cut' / fn, quality=90, method=6)
        piv = piv or [x0 + (cx0 + cx1) / 2, y0 + (cy0 + cy1) / 2]
        r = lambda v: round(float(v), 1)
        entry['parts'].append({'n': pn, 'f': fn, 'x': r((cx0 - bx0) * s), 'y': r((cy0 - by0) * s), 'w': r((cx1 - cx0) * s),
                               'h': r((cy1 - cy0) * s), 'px': r((piv[0] - x0 - bx0) * s), 'py': r((piv[1] - y0 - by0) * s),
                               **({'sf': sf} if sf else {})})
    if sheet is not None:
        tile = Image.new('RGB', (round(bw * s) + 20, round(bh * s) + 40), (150, 150, 150))
        d = ImageDraw.Draw(tile)
        for p in entry['parts']:
            pim = Image.open(out / 'cut' / p['f']).resize((max(1, round(p['w'])), max(1, round(p['h']))))
            tile.paste(pim, (round(p['x']) + 10, round(p['y']) + 30), pim)
        for p in entry['parts']:
            if len(entry['parts']) > 1: d.rectangle([p['x'] + 10, p['y'] + 30, p['x'] + p['w'] + 10, p['y'] + p['h'] + 30], outline=(0, 90, 200))
            d.ellipse([p['px'] + 6, p['py'] + 26, p['px'] + 14, p['py'] + 34], outline=(220, 0, 0), width=2)
        d.line([entry['ax'] + 2, entry['ay'] + 30, entry['ax'] + 18, entry['ay'] + 30], fill=(0, 160, 0), width=3)
        d.text((4, 4), f"{name} {entry['w']:.0f}x{entry['h']:.0f}", fill=(0, 0, 0))
        sheet.append(tile)
    # a piece re-lifted with other parts (a cat split into legs) leaves its old pictures behind: remove them, and say so
    keep = {p['f'] for p in entry['parts']} | {p['sf'] for p in entry['parts'] if p.get('sf')}
    # ponytail: a part name is one word, so 'man-old.webp' of a piece 'man-old' would count as a part of 'man'
    own = re.compile(re.escape(name) + r'(-[A-Za-z0-9]+)?(-sh)?\.webp')
    for f in (out / 'cut').glob(f'{name}*.webp'):
        if own.fullmatch(f.name) and f.name not in keep: f.unlink(); print(f'removed {f.name} (no longer a part of {name})')
    return entry


def check_box(book, name, S):
    """Stops the run at a set whose box is off its page, and names one that runs past its edge."""
    H, W = book.page(S['page']).shape[:2]; x0, y0, x1, y1 = S.get('box', [0, 0, W, H])
    if min(x0, y0) < 0 or x0 >= min(x1, W) or y0 >= min(y1, H): sys.exit(f'{name}: its box {[x0, y0, x1, y1]} is off the page ({W}x{H}); nothing was written')
    if x1 > W or y1 > H: print(f'WARNING {name}: its box {[x0, y0, x1, y1]} runs past the page ({W}x{H}); the picture ends at the edge of the page, short of the place the box would fill', file=sys.stderr)


def lift_set(book, name, S, res, out):
    page = book.page(S['page']).copy(); H, W = page.shape[:2]; whole = (H, W)
    for e in S.get('erase', []): check_poly(f'{name} erase', e, W, H); page[poly_mask(whole, e)] = book.blank
    t = book.tone(page, S.get('levels'))
    fills, m = S.get('fill', []), np.zeros(whole, bool)
    for f in fills: check_poly(f'{name} fill', f, W, H); m |= poly_mask(whole, f)
    if m.any() and not book.colour:
        ys_, xs_ = np.nonzero(m); g = 40   # inpaint only round the holes: the whole page takes minutes
        a0, b0, a1, b1 = max(0, ys_.min() - g), max(0, xs_.min() - g), ys_.max() + g, xs_.max() + g
        t8 = (t * 255).astype(np.uint8); t8[a0:a1, b0:b1] = cv2.inpaint(t8[a0:a1, b0:b1], m[a0:a1, b0:b1].astype(np.uint8), 9, cv2.INPAINT_TELEA)
        t = t8.astype(float) / 255
    rgb = book.rgb(t, page)
    made = []
    for Lr in S.get('layers', []):
        check_poly(f"{name}.{Lr['name']}", Lr['poly'], W, H); made.append((Lr, poly_mask(whole, Lr['poly'])))
    taken = np.any([lm for _, lm in made], axis=0) if made else np.zeros(whole, bool)
    if m.any() and book.colour:   # each layer's part of a hole from what shows of that layer, the rest from outside them all
        m = grow(m, EDGE); front = np.zeros(whole, bool)
        for n, own in [(Lr['name'], lm) for Lr, lm in made][::-1] + [('base', ~taken)]:
            here = m & own & ~front
            rgb[here] = carry_on(rgb, here, ~own | m | front, f'{name}.{n} fill')[here]; front |= own
    for poly, src in book.patch(S, W, H):
        m = cv2.GaussianBlur(poly_mask(whole, poly).astype(np.float32), (0, 0), 3)[..., None]
        rgb = rgb * (1 - m) + src * m
    x0, y0, x1, y1 = S.get('box', [0, 0, W, H])
    wx, wy, ww = [*(S.get('world') or []), None, None, None][:3]   # [x, y] alone: w is fitted, as with no world
    if ww is None:
        ww = (x1 - x0) * 900 / (y1 - y0)
        wx, wy = 800 - ww / 2 if wx is None else wx, 0 if wy is None else wy
    s = ww / (x1 - x0)
    base = S.get('base', {'name': 'page', 'k': 1})
    keep_base = S.get('keepUnder', False)   # True: the base keeps what layers cover (for small parallax)
    entries, files = [], []
    px_, py_ = [round(v / s) for v in S.get('pad', [300, 60])]   # paper round the page, in page px: the frame is wider than a page
    planes = [(base, np.ones(whole, bool), rgb)] + [(Lr, m, rgb) for Lr, m in made]
    if not keep_base and not book.colour:
        under = rgb.copy(); under[taken] = book.paper; planes[0] = (base, planes[0][1], under)   # what the layers cover is plain paper in the base, never a hole
    for i, (Lr, m, pic) in enumerate(planes):
        if not keep_base and book.colour and i < len(made):   # the plane goes on a little way behind the layers in front of it
            front = grow(np.any([lm for _, lm in made[i:]], axis=0) & m, EDGE) & m   # EDGE only where one does lie over it
            if front.any(): pic = carry_on(rgb, front, ~m, f"{name}.{Lr['name']}", rim=round(H * .02))
        a = cv2.GaussianBlur(m.astype(np.float32), (3, 3), 0.8)
        rgba = np.dstack([pic, a * 255])[y0:y1, x0:x1]
        # a layer that holds the box's whole edge is its frame: it gets the paper too, or the base drifts out past it
        cut = m[y0:y1, x0:x1]; padded = Lr is base or min(cut[0].min(), cut[-1].min(), cut[:, 0].min(), cut[:, -1].min())
        if padded and (px_ or py_):
            pad = np.zeros((rgba.shape[0] + 2 * py_, rgba.shape[1] + 2 * px_, 4)); pad[...] = [*book.paper, 255]
            pad[py_:py_ + rgba.shape[0], px_:px_ + rgba.shape[1]] = rgba; rgba = pad
        yy, xx = np.nonzero(rgba[..., 3] > 3)
        if not len(xx): print(f"WARNING {name}.{Lr['name']}: layer is empty inside the box", file=sys.stderr); continue
        cx0, cy0, cx1, cy1 = (xx.min(), yy.min(), xx.max() + 1, yy.max() + 1) if not padded else (0, 0, rgba.shape[1], rgba.shape[0])
        im = Image.fromarray(rgba[cy0:cy1, cx0:cx1].astype(np.uint8), 'RGBA')
        im = im.resize((round((cx1 - cx0) * s * res), round((cy1 - cy0) * s * res)), Image.LANCZOS)
        if padded: cx0 -= px_; cy0 -= py_; cx1 -= px_; cy1 -= py_
        files.append((Lr['name'], im))
        entries.append({'name': Lr['name'], 'k': Lr.get('k', 1), 'box': [round(float(wx + cx0 * s), 1), round(float(wy + cy0 * s), 1), round(float((cx1 - cx0) * s), 1), round(float((cy1 - cy0) * s), 1)],
                        'soft': True, **({'stage': True} if Lr.get('stage') else {})})
    d = out / 'sets' / name; d.mkdir(parents=True, exist_ok=True)
    for f in d.glob('*.webp'): f.unlink()
    for n, im in files:
        im.save(d / f'{n}.webp', quality=88, method=6)
        im.filter(ImageFilter.GaussianBlur(5 * res)).save(d / f'{n}-soft.webp', quality=78, method=6)
    pages = S['page'] if isinstance(S['page'], list) else [S['page']]
    entries[0]['paper'] = '#%02x%02x%02x' % tuple(int(v) for v in book.paper)   # paperCam lays the set on a sheet of it
    entries[0]['page'] = {'pages': [[n, book.page(n).shape[1]] for n in pages], 's': round(float(s), 5), 'x0': int(x0), 'y0': int(y0), 'wx': round(float(wx), 2), 'wy': round(float(wy), 2)}
    print('set', name, [(e['name'], e['box']) for e in entries], f'(page px x {s:.3f})')
    return entries


def selftest():
    """Both modes on a made-up page: yellowed paper, a hatched wall, a red ball on it, a pale wash and a ball on blank paper."""
    scan, paper = np.array([250, 236, 200.]), [246, 240, 224]
    a = np.empty((600, 500, 3)); a[...] = scan; a[:, :40] -= [0, 5, 8]            # the gutter's paper is yellower
    a[100:400, 60:440] = [225, 205, 150]; a[100:400, 60:440:8] = a[100:400, 61:440:8] = [90, 50, 30]   # upright hatching
    yy, xx = np.mgrid[:600, :500]
    a[(xx - 250) ** 2 + (yy - 250) ** 2 < 60 ** 2] = [200, 60, 40]
    a[480:560, 60:200] = scan - [2, 6, 14]                                        # a wash barely darker than the paper
    a[(xx - 350) ** 2 + (yy - 520) ** 2 < 40 ** 2] = [60, 120, 170]
    ring = lambda x, y, r: [[x + r * np.cos(u), y + r * np.sin(u)] for u in np.linspace(0, 2 * np.pi, 40)[:-1]]
    ball = ring(250, 250, 62)
    m = {'paper': paper, 'setRes': 1, 'pieces': {'ball': {'page': 'p', 'scale': 1, 'poly': ball, 'mask': 'poly', 'shadow': 0},
         'split': {'page': 'p', 'scale': 1, 'poly': ball, 'mask': 'poly', 'shadow': 0, 'parts': {'half': {'poly': [[250, 180], [320, 180], [320, 320], [250, 320]], 'under': 'fill'}}},
         'blue': {'page': 'p', 'scale': 1, 'poly': ring(350, 520, 55), 'shadow': 0}, 'lost': {'page': 'p', 'poly': ring(250, 250, 90)}},
         'sets': {'s': {'page': 'p', 'world': [0, 0, 500], 'pad': [0, 0], 'layers': [{'name': 'ball', 'poly': ball, 'k': 1.1}]},
                  'f': {'page': 'p', 'world': [0, 0, 500], 'pad': [0, 0], 'fill': [ball]},
                  'patched': {'page': 'p', 'world': [0, 0, 500], 'pad': [0, 0], 'patch': [{'file': None, 'poly': ball}]}}}
    with tempfile.TemporaryDirectory() as d:
        d = pathlib.Path(d); Image.fromarray(a.astype(np.uint8)).save(d / 'p.png'); a[100:400, 60:440] = [40, 90, 60]; Image.fromarray(a.astype(np.uint8)).save(d / 'patch.png')
        m['sets']['patched']['patch'][0]['file'] = d / 'patch.png'; got, said = {}, {}
        for mode in ('ink', 'colour'):
            err = io.StringIO(); out = d / mode; book = Book({**m, 'colour': mode == 'colour'}, d)
            with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()):
                for n, P in m['pieces'].items(): lift_piece(book, n, P, 1, out, None)
                for n, S in m['sets'].items(): lift_set(book, n, S, 1, out)
            said[mode] = err.getvalue()
            got[mode] = {f.relative_to(out).with_suffix('').as_posix(): np.asarray(Image.open(f).convert('RGBA'), float) for f in out.rglob('*.webp')}
        # a painted page to its edges, a yard that runs on behind a wall, a hole with nothing round it, and scanPaper from two manifests
        sky = np.empty((300, 300, 3)); sky[...] = [140, 180, 235]; sky[:6] = [250, 236, 200]; Image.fromarray(sky.astype(np.uint8)).save(d / 'sky.png')
        yard = np.empty((300, 300, 3)); yard[...] = scan; yard[40:260, 40:260] = [90, 150, 80]; yard[40:260, 150:260] = [190, 50, 40]; Image.fromarray(yard.astype(np.uint8)).save(d / 'yard.png')
        sq = lambda x0, y0, x1, y1: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; put = {'world': [0, 0, 300], 'pad': [0, 0]}
        one = {'paper': paper, 'colour': True, 'setRes': 1, 'scanPaper': {'sky': [250, 236, 200]}, 'sets': {
            'yard': {'page': 'yard', **put, 'fill': [sq(110, 100, 148, 180)], 'layers': [{'name': 'yard', 'poly': sq(40, 40, 260, 260)}, {'name': 'wall', 'poly': sq(150, 40, 260, 260)}]},
            'framed': {'page': 'yard', 'world': [0, 0, 300], 'pad': [50, 20], 'layers': [{'name': 'mat', 'poly': [[0, 0], [300, 0], [300, 300], [0, 300], [0, 0], [40, 40], [40, 260], [260, 260], [260, 40], [40, 40]]}]},
            'inside': {'page': 'yard', 'world': [0, 0, 300], 'box': [80, 80, 220, 220], 'pad': [50, 20], 'layers': [{'name': 'mat', 'poly': [[0, 0], [300, 0], [300, 30], [0, 30]]}]},
            'all': {'page': 'yard', **put, 'fill': [sq(0, 0, 300, 300)]}}}
        two = {'scanPaper': {'yard': scan.tolist()}, 'sets': {'sky': {'page': 'sky', **put}}}
        for n, x in (('one', one), ('two', two)): (d / f'{n}.json').write_text(json.dumps(x))
        def lift(manifests):   # a run of the script itself
            argv, sys.argv = sys.argv, ['lift.py', *map(str, manifests), '--pages', str(d), '--out', str(d / 'more')]
            try: main()
            finally: sys.argv = argv
        err = io.StringIO()
        with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()): lift([d / 'one.json', d / 'two.json'])
        more = err.getvalue(); sky_, yard_ = (np.asarray(Image.open(d / 'more' / 'sets' / f).convert('RGB'), float) for f in ('sky/page.webp', 'yard/yard.webp')); mat = np.asarray(Image.open(d / 'more' / 'sets/framed/mat.webp'), float)
        rim = np.empty((300, 300, 3)); rim[...] = [160, 215, 160]; rim[12:-12, 12:-12] = scan; Image.fromarray(rim.astype(np.uint8)).save(d / 'rim.png'); rim[...] = [225, 140, 125]; rim[12:-12, 12:-12] = [100, 110, 140]; Image.fromarray(rim.astype(np.uint8)).save(d / 'warm.png')
        with contextlib.redirect_stderr(io.StringIO()) as err: b = Book({'colour': True}, d); b.page('sky'); b.page('rim'); b.page('warm'); unmeasured = err.getvalue()
        pale = np.empty((300, 300, 3)); pale[...] = scan; pale[30:-30, 30:-30] = 226; Image.fromarray(pale.astype(np.uint8)).save(d / 'pale.png')
        with contextlib.redirect_stderr(io.StringIO()) as err: Book({'colour': True}, d).page('pale')
        greys = err.getvalue(); far = np.zeros((300, 300), bool); far[:, :100] = True; mid = np.zeros((300, 300), bool); mid[:, 100:193] = True   # what is left to copy lies past a wide obstruction
        two_ = np.full((300, 300, 3), 200.); two_[far] = [250, 0, 0]; two_[mid] = [0, 0, 250]
        keep = np.zeros((103, 103), bool); keep[:, 37:48] = True; thin = np.full((103, 103, 3), 200.); thin[::6] = thin[1::6] = 60; thin[~keep] = [250, 0, 0]
        strip = carry_on(thin, ~keep, np.zeros_like(keep), 'thin')   # one patch wide, at an odd column
        off = []; before = {f: f.stat().st_mtime_ns for f in (d / 'more').rglob('*') if f.is_file()}
        for box in ([310, 50, 410, 150], [-10, 20, 100, 200]):   # after a set that is in order
            (d / 'off.json').write_text(json.dumps({**one, 'sets': {'yard': one['sets']['yard'], 'off': {'page': 'yard', 'box': box}}}))
            try: lift([d / 'off.json'])
            except SystemExit as e: off.append(str(e))
        with contextlib.redirect_stderr(io.StringIO()): across = carry_on(two_, far, mid, 'far')
        # a red coat with an arm on it and a blue part beside the arm; and two layers that only touch, a dark line at the seam
        coat = np.empty((300, 300, 3)); coat[...] = scan; coat[50:250, 50:250] = [200, 60, 40]; coat[100:200, 140:180] = [90, 150, 80]; coat[90:210, 186:250] = [60, 90, 200]; Image.fromarray(coat.astype(np.uint8)).save(d / 'coat.png')
        seam = np.empty((300, 300, 3)); seam[...] = scan; seam[40:260, 40:150] = [90, 150, 80]; seam[40:260, 146:148] = 40; seam[40:260, 150:260] = [190, 50, 40]; Image.fromarray(seam.astype(np.uint8)).save(d / 'seam.png')
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            b = Book({'paper': paper, 'colour': True}, d)
            lift_piece(b, 'coat', {'page': 'coat', 'scale': 1, 'poly': sq(50, 50, 249, 249), 'mask': 'poly', 'shadow': 0, 'parts': {'arm': {'poly': sq(140, 100, 180, 200), 'under': 'fill'}, 'bag': {'poly': sq(186, 90, 249, 210)}}}, 1, d / 'joints', None)
            lift_set(b, 'seam', {'page': 'seam', **put, 'layers': [{'name': 'yard', 'poly': sq(40, 40, 149, 260)}, {'name': 'wall', 'poly': sq(150, 40, 260, 260)}]}, 1, d / 'joints')
        arm = np.asarray(Image.open(d / 'joints/cut/coat-body.webp').convert('RGB'), float)[60:140, 95:125]; line = np.asarray(Image.open(d / 'joints/sets/seam/yard.webp').convert('RGB'), float)[100, 104:109].min()
        big = np.zeros((500, 500), bool); big[100:400, 100:400] = True; lines = np.full((500, 500, 3), 220.); lines[:, ::6] = lines[:, 1::6] = 60
        drawn = lines.copy(); drawn[big] = 0; whole_hole = carry_on(drawn, big, np.zeros_like(big), 'big')
        same = Book({'paper': paper, 'colour': True}, d); own = next(same.patch({'page': 'p', 'patch': [{'file': d / 'p.png', 'poly': ball}]}, 500, 600))[1]
        with contextlib.redirect_stderr(io.StringIO()) as err: check_box(Book({'colour': True}, d), 'past', {'page': 'yard', 'box': [0, 0, 300, 400]})
        past = err.getvalue(); untouched = before == {f: f.stat().st_mtime_ns for f in (d / 'more').rglob('*') if f.is_file()}
    c, k = got['colour'], got['ink']; page, fill = c['sets/s/page'][..., :3], c['sets/f/page'][..., :3]
    near = lambda px, want, by=8: np.abs(np.asarray(px) - want).max() <= by
    gain = np.array(paper) / scan
    hatch = lambda im: im[:, :, 1][190:200, 260:300].std()   # upright strokes inside the ball's rim
    tests = {
        'blank paper is the book\'s paper, gutter too': near(page[20, 10:490].mean(0), paper, 2) and near(page[20, 10], paper, 3),
        'a pale wash keeps its tint': near(page[520, 130], (scan - [2, 6, 14]) * gain, 3),
        'a colour stays, levelled with the paper': near(c['cut/ball'][62, 62, :3], np.array([200, 60, 40]) * gain),
        'auto cuts a painted figure off blank paper': abs((c['cut/blue'][..., 3] > 128).sum() / (np.pi * 40 ** 2) - 1) < .05,
        'auto on painted ground is named': 'lost' in said['colour'] and 'painted ground' in said['colour'] and 'blue' not in said['colour'],
        'under a layer the hatching goes on': hatch(page) > 25 and not near(page[195, 260:300].mean(0), paper, 20),
        'a fill leaves no trace of the figure': hatch(fill) > 25 and (fill[180:320, 180:320, 0] - fill[180:320, 180:320, 1]).max() < 80,
        'a part lifted off leaves its body coloured behind it': near(c['cut/split-body'][62, 90], [*np.array([200, 60, 40]) * gain, 255], 12),
        'a patch is levelled as its page is': near(c['sets/patched/page'][250, 250, :3], np.array([40, 90, 60]) * gain),
        'a fill in a yard never copies the wall in front of it': yard_[60:140, 72:108, 0].max() < 140,
        'a page painted to its edges is named, and scanPaper from a second manifest adds to the first\'s': 'WARNING page sky' in unmeasured and 'WARNING page rim' in unmeasured and 'WARNING page warm' in unmeasured and 'WARNING page' not in more and near(sky_[150, 150], (np.array([140, 180, 235]) * gain).clip(0, 255)),
        'yellowed paper round a grey picture is still paper': not greys,
        'a hole with nothing round it is named': 'all.base fill' in more and 'nothing round the hole' in more,
        'a hole far from the rest of its layer still loses the figure': near(across[150, 50], [200, 200, 200]) and strip[40:60, 5].mean(1).std() > 40,
        'a box off its page stops the run before anything is written': [o[:12] for o in off] == ['off: its box'] * 2 and untouched and 'WARNING past: its box' in past,
        'behind a part comes the body, not the part beside it': arm[..., 2].max() < 90 and arm[..., 0].min() > 150,
        'a layer that only touches the one in front keeps its edge': line < 60,
        'a big hole is drawn to its middle': whole_hole[240:260, 200:300].mean(2).std() > 60,
        'a frame layer brings the paper round the page': mat.shape[:2] == (340, 400) and near(mat[10, 10], [*paper, 255], 3) and mat[170, 200, 3] == 0 and 'inside.mat: layer is empty' in more,
        'a patch that is the page itself changes nothing': np.abs(own - same.page('p')).max() < 1,
        'ink mode still draws in two colours': near(k['sets/s/page'][250, 250], [*paper, 255], 3) and near(k['sets/s/ball'][60, 60, :3], k['cut/ball'][62, 62, :3]),
    }
    for n, ok in tests.items(): print('ok  ' if ok else 'FAIL', n)
    sys.exit(0 if all(tests.values()) else 1)


def main():
    if sys.argv[1:] == ['--selftest']: return selftest()
    if len(sys.argv) > 1 and sys.argv[1] == 'grid':
        ap = argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('src'); ap.add_argument('out')
        ap.add_argument('--box'); ap.add_argument('--step', type=int, default=100); a = ap.parse_args()
        return grid(a.src, a.out, [int(v) for v in a.box.split(',')] if a.box else None, a.step)
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('manifests', nargs='+'); ap.add_argument('--pages', required=True); ap.add_argument('--out', required=True)
    ap.add_argument('--only', nargs='+'); ap.add_argument('--sheet')
    a = ap.parse_args()
    m = {}
    for f in a.manifests:
        d = json.loads(pathlib.Path(f).read_text(encoding='utf-8'))
        for k, v in d.items():
            m[k] = {**m.get(k, {}), **v} if isinstance(v, dict) and k in ('pieces', 'sets', 'scanPaper') else v
    out = pathlib.Path(a.out)
    # several workers may lift into one book at once: one run at a time, so no run's cut.js or sets.js is lost
    key = hashlib.md5(str(out.resolve()).encode()).hexdigest()[:10]
    lock = open(pathlib.Path(tempfile.gettempdir()) / f'lift-{key}.lock', 'w')
    if fcntl:
        fcntl.flock(lock, fcntl.LOCK_EX)
    else:
        print('note: no file lock on this system (fcntl): run one lift.py into this book at a time, or one run loses the other\'s cut.js/sets.js entries')
    book = Book(m, a.pages); res = m.get('res', 2.5); set_res = m.get('setRes', 2)
    want = lambda n: not a.only or n in a.only
    cut_js = out / 'cut' / 'cut.js'
    cut = json.loads(cut_js.read_text().split('=', 1)[1].strip().rstrip(';')) if cut_js.exists() else {}
    sheet = [] if a.sheet else None
    for n, S in m.get('sets', {}).items():   # before the first file is written
        if want(n): check_box(book, n, S)
    for n, P in m.get('pieces', {}).items():
        if want(n):
            e = lift_piece(book, n, P, res, out, sheet)
            if e: cut[n] = e; print('piece', n, f"{e['w']:.0f}x{e['h']:.0f}", [p['n'] for p in e['parts']])
    if cut:
        cut_js.parent.mkdir(parents=True, exist_ok=True)
        cut_js.write_text('window.CUT = ' + json.dumps(cut, separators=(',', ':')) + ';\n')
    sets_js = out / 'sets' / 'sets.js'
    sets = json.loads(sets_js.read_text().split('=', 1)[1].strip().rstrip(';')) if sets_js.exists() else {}
    for n, S in m.get('sets', {}).items():
        if want(n):
            sets[n] = lift_set(book, n, S, S.get('res', set_res), out)
            sets_js.parent.mkdir(parents=True, exist_ok=True)
            sets_js.write_text('window.SETS = ' + json.dumps(sets) + ';\n')
    if a.only:
        for n in a.only:
            if n not in m.get('pieces', {}) and n not in m.get('sets', {}): print(f'WARNING --only {n}: no such piece or set', file=sys.stderr)
    if sheet:
        W = 1800; rows, row, x, h = [], [], 0, 0
        for t in sheet:
            if x + t.width > W and row: rows.append((row, h)); row, x, h = [], 0, 0
            row.append((x, t)); x += t.width + 6; h = max(h, t.height)
        rows.append((row, h))
        S = Image.new('RGB', (W, sum(h for _, h in rows) + 6 * len(rows)), (120, 120, 120)); y = 0
        for r, h in rows:
            for x, t in r: S.paste(t, (x, y))
            y += h + 6
        p = pathlib.Path(a.sheet); p.mkdir(parents=True, exist_ok=True)
        f = p / ('pieces-' + '-'.join(a.only) + '.jpg' if a.only else 'pieces.jpg')   # --only: never over the whole run's sheet
        S.save(f, quality=85); print('sheet', f)


if __name__ == '__main__':
    main()
