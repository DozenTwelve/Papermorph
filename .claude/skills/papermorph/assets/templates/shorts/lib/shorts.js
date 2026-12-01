/* shorts.js: the shorts kit, for an upright film (<html data-stage="portrait">, 900 x 1600) on a phone feed.
   This is the book's own copy: its colours come from lib/book.css (--dark, --light, --red, … below), fonts from
   lib/fonts.css; add the film's own pieces
   (its cast's sizes, its recurring cards, a map) in a second file of the book, loaded after this one.
   Loaded after engine.js, timings.js and icons.js; a chapter defines CHAPTER and BEATS (plain tuples mapped with
   shortsBeat), calls the engine's music() and then startShorts(). Every helper is a pure function of the beat clock, so
   pause, seek, ?beat=N&t=S and export.py agree. Sound effects are the engine's sfx(); BEAT_ID lets helpers call it. */
'use strict';
/* ---------- the look ----------
   Full bleed, one idea per shot, 1–3 s a shot.
   Platforms draw over the top 120 and the bottom 300 of the 900 x 1600 stage, and their buttons over the right 90
   between y 700 and 1300: words stay in x 50..810, y 130..1290. Pictures may run under all of it. */
// Neither face has Arabic letters: an Arabic word takes the face after it
const SANS = '"Oswald", "Arial Narrow", "Segoe UI", "SF Arabic", "Geeza Pro", "Noto Sans Arabic", sans-serif',
  SERIF = '"EB Garamond", Georgia, "Noto Naskh Arabic", "Traditional Arabic", "Times New Roman", serif';
const TEXT_CTX = document.createElement('canvas').getContext('2d');
// the palette: lib/book.css may set each as a custom property (--dark: #0b0d11), read as #rrggbb; else these defaults
const shortsColour = (name, d) => { TEXT_CTX.fillStyle = d; TEXT_CTX.fillStyle = bookSetting('--' + name) || d; return TEXT_CTX.fillStyle; };
const DARK = shortsColour('dark', '#1f1b16'), RED = shortsColour('red', '#c8281e'), TEAL = shortsColour('teal', '#2f6f73'),
  LIGHT = shortsColour('light', '#ece4d3'), MUTED = shortsColour('muted', '#8a7d68'), MARK = shortsColour('mark', '#ffd23f'),
  SEA = shortsColour('sea', '#123c44');
const CX = 450, W = 900, H = 1600;
const inkW = (str, size, font = SANS, weight = 600) => { TEXT_CTX.font = `${weight} ${size}px ${font}`; return TEXT_CTX.measureText(str).width; };
const rect = (p, x, y, w, h, attrs = {}) => mk('rect', { x, y, width: w, height: h, ...attrs }, p);
const ramp01 = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const smooth = q => q * q * (3 - 2 * q);
function seeded(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
// the cut-out figures' widths at 1000 tall, by file name: the book fills it, Object.assign(MEME, { 'meme-cook': 672 })
const MEME = {};
// a cut-out's width at h tall; a name MEME lacks says so once, by name, and stands in at 0.6 of its height
const MEME_MISSED = new Set();
function memeW(name, h) {
  if (MEME[name]) return MEME[name] * h / 1000;
  if (!MEME_MISSED.has(name)) { MEME_MISSED.add(name); console.error(`meme '${name}': no width in MEME: the book sets each cut-out's width at 1000 tall, Object.assign(MEME, { '${name}': 600 })`); }
  return .6 * h;
}
// one meme crossing the frame left to right, then a fast swarm of the same (smaller and higher is farther away):
// first at t0 for `cross` s, h tall with its foot at y; then n more from t0 + after
function swarm(g, name, t0, { h = 560, y = 1500, cross = 1.6, n = 16, after = 1.3, seed = 7, hmin = 300, ymin = 1180 } = {}) {
  const w = memeW(name, h);
  const e = meme(g, name, -w / 2 - 40, y, h, t0, { rise: 0, dur: .01 });
  tw(e, { x: W + w / 2 + 40 }, t0, cross, lin); sfx(BEAT_ID, t0 + .1, 'whoosh', .6);
  const R = seeded(seed);
  for (let i = 0; i < n; i++) {
    const t1 = t0 + after + i * .12 + R() * .08, far = R(), hh = hmin + (1 - far) * (h - hmin), ww = memeW(name, hh);
    const f = meme(g, name, -ww / 2 - 20, ymin + (1 - far) * (y - ymin), hh, t1, { rise: 0, dur: .01 });
    tw(f, { x: W + ww / 2 + 20 }, t1, .55 + far * .35, lin);
    if (i % 4 === 0) sfx(BEAT_ID, t1, 'whoosh', .35);
  }
}

// A shot: a full-frame group on screen from t0 to t1, a hard cut in and out; `whip` slides it in with motion blur.
let fxN = 0;
function shot(p, t0, t1, { bg, whip = false, swipe = false } = {}) {
  const g = G(p, { o: 0 });
  // the blur is on only while the shot slides in: a filter left on costs every frame after (most in Firefox)
  const blur = (q, b, sd) => { b.setAttribute('stdDeviation', sd); if (q < 1) g.setAttribute('filter', `url(#${b.parentNode.id})`); else g.removeAttribute('filter'); };
  g._on = [t0, t1 === undefined ? Infinity : t1 + .29];   // the shot's window, which paperMap() draws in by default
  if (bg) rect(g, -20, -20, W + 40, H + 40, { fill: bg });
  if (t0 <= .01) put(g, { o: 1 }); else show(g, t0, .01, lin);   // a beat's first shot is there on its first frame
  // the old shot stays until the next one has finished sliding in (whip, swipe), so nothing shows through behind it
  if (t1 !== undefined) hide(g, t1 + .28, .01, lin);
  if (whip) {
    const id = 'whip' + (++fxN), f = mk('filter', { id, x: '-30%', y: 0, width: '160%', height: '100%' }, mk('defs', {}, g));
    const b = mk('feGaussianBlur', { stdDeviation: '0 0' }, f);
    prog(q => { put(g, { x: W * .6 * (1 - q) }); blur(q, b, `${(1 - q) * 60} 0`); }, t0, .26, out);
    sfx(BEAT_ID, t0, 'whoosh', .5);
  }
  if (swipe) {   // a feed scrolled up: the next clip rises from the bottom, blurred along its motion
    const id = 'swp' + (++fxN), f = mk('filter', { id, x: 0, y: '-30%', width: '100%', height: '160%' }, mk('defs', {}, g));
    const b = mk('feGaussianBlur', { stdDeviation: '0 0' }, f);
    prog(q => { put(g, { y: H * (1 - q) }); blur(q, b, `0 ${(1 - q) * 50}`); }, t0, .2, out);
    sfx(BEAT_ID, t0, 'whoosh', swipe === 'quiet' ? .18 : .4);
  }
  return g;
}
let BEAT_ID = '';   // the beat being built, for sfx() calls made by helpers
// a full-bleed picture with a slow push from scale s0 to s1 (and drift dx, dy) over t0..t1. A drift wider than the
// push leaves room for (W (s1 - 1) / 2 across, H (s1 - 1) / 2 down) would bare the frame's edge: it is held to that,
// and the console names the s1 that would let it go the whole way
function photo(g, name, t0, t1, { s0 = 1.02, s1 = 1.1, dx = 0, dy = 0, dim = 0, ai = true } = {}) {
  const mx = W * (s1 - 1) / 2, my = H * (s1 - 1) / 2;
  if (Math.abs(dx) > mx + .5 || Math.abs(dy) > my + .5) {
    console.warn(`photo '${name}': a drift of ${dx}, ${dy} at s1 ${s1} would show the frame's edge, so it stops at ${Math.round(Math.sign(dx) * Math.min(Math.abs(dx), mx))}, ${Math.round(Math.sign(dy) * Math.min(Math.abs(dy), my))}: s1 ${(1 + Math.max(2 * Math.abs(dx) / W, 2 * Math.abs(dy) / H)).toFixed(3)} lets it drift all the way`);
    dx = Math.max(-mx, Math.min(mx, dx)); dy = Math.max(-my, Math.min(my, dy));
  }
  const im = G(g, { x: CX, y: H / 2, s: s0 });
  mk('image', { href: `../img/${name}.webp`, x: -W / 2, y: -H / 2, width: W, height: H, preserveAspectRatio: 'xMidYMid slice' }, im);
  tw(im, { s: s1, x: CX + dx, y: H / 2 + dy }, t0, t1 - t0, lin);
  if (dim) rect(g, 0, 0, W, H, { fill: '#000', opacity: dim });
  if (ai) srcTag(g, translate('aiIllustration'), 50, 150, t0);
  return im;
}
// a found photograph, full bleed with a slow push (opts as photo()), tagged with its source instead of "AI illustration"
function found(g, name, source, t0, t1, opts = {}) {
  const im = photo(g, name, t0, t1, { ...opts, ai: false });
  srcTag(g, source, 50, 150, t0);
  return im;
}
// a picture's [width, height] from ART (img/art.js, from prep.py). A name ART lacks (a picture added or resized by hand)
// warns once, by name, and stands in at the frame's size, so its beat still draws and check.py lists the warning
const ART_MISSED = new Set();
function artSize(name) {
  if (typeof ART !== 'undefined' && ART[name]) return ART[name];   // looked up when a beat builds: art.js may load after the kit
  if (!ART_MISSED.has(name)) { ART_MISSED.add(name); console.warn(`no '${name}' in ART (img/art.js): prep.py writes each picture's size there; one made by hand needs its [width, height]`); }
  return [W, H];
}
// a picture sized by ART (img/art.js): centred on (x, y), h (or w) px; enters at t0 rising from dy, or is there when
// t0 is undefined. A picture whose point is its text (a sign, a headline) goes in whole like this, not full bleed
function plate(g, name, x, y, { h, w, t0, dy = 60, r = 0 } = {}) {
  const [iw, ih] = artSize(name), k = w ? w / iw : h / ih, e = G(g, { x, y: t0 === undefined ? y : y + dy, r, o: t0 === undefined ? 1 : 0 });
  mk('image', { href: `../img/${name}.webp`, x: -iw * k / 2, y: -ih * k / 2, width: iw * k, height: ih * k }, e);
  if (t0 !== undefined) tw(e, { y, o: 1 }, t0, .35, out);
  e._x = x; e._y = y;
  return e;
}
// a landscape picture larger than the frame, moved by a camera: keys [t, fx, fy, s], the point (fx, fy) of the picture
// (fractions of its width and height) at the frame's centre at scale s; eased between keys, the first held from 0.
// No edge ever shows (ART gives its size)
function wide(g, name, keys) {
  const [iw, ih] = artSize(name), k = Math.max(H / ih, W / iw), Ws = iw * k, Hs = ih * k;
  const im = G(g, {});
  mk('image', { href: `../img/${name}.webp`, x: -Ws / 2, y: -Hs / 2, width: Ws, height: Hs }, im);
  const clamp = (v, size, frame) => size < frame ? frame / 2 : Math.min(size / 2, Math.max(frame - size / 2, v));
  const at = ([, fx, fy, s]) => ({ x: clamp(CX - s * (fx - .5) * Ws, Ws * s, W), y: clamp(H / 2 - s * (fy - .5) * Hs, Hs * s, H), s });
  put(im, at(keys[0]));
  keys.slice(1).forEach((key, i) => { const t = keys[i][0]; tw(im, at(key), t, key[0] - t, io); });
  return im;
}
// a small grey label top left: a source or "AI illustration"; shown with ?tags (as export.py shows them), so a cut
// being worked on stays clean while the calls stay in place. A long tag is set smaller to end inside x 810; a second
// tag at the same spot of the same shot (an AI picture and a number's source) stacks below the first.
// { always: true } shows it in the page too: for a unit or a source the viewer is meant to read (mm Hg under a number)
const TAGS = new URLSearchParams(location.search).has('tags');
function srcTag(g, str, x, y, t0, { always = false } = {}) {
  if (!TAGS && !always) return G(g, { o: 0 });
  str = str.toUpperCase();
  const at = g._tags || (g._tags = {}), n = at[x + ',' + y] = (at[x + ',' + y] || 0) + 1;
  // the box fits the drawn text: letter-spacing (.06em) adds that much after every character; 4 px spare for Gecko.
  // Arabic letters join, so an Arabic tag is not spaced out
  const ls = isRTL(str) ? 0 : .06, textW = size => inkW(str, size, SANS, 500) + str.length * size * ls;
  const size = Math.min(20, 20 * (806 - x - 20) / textW(20)), w = textW(size) + 20;
  const e = G(g, { x, y: y + (n - 1) * 38, o: 0 });
  rect(e, 0, -22, w, 30, { fill: 'rgba(20,18,15,.55)', rx: 3 });
  T(e, str, { x: 10, y: 0, size, fill: '#f0ebe0', font: SANS, weight: 500 }).setAttribute('letter-spacing', `${ls}em`);
  show(e, t0, .2, lin);
  return e;
}
// big condensed capitals popping in (a word or two); stroke: a dark edge to read over pictures. A word wider than maxW
// is set smaller to fit: 660 keeps a centred word and its stroke inside the safe box (x 50-810)
function word(g, str, x, y, t0, { size = 120, fill = DARK, anchor = 'middle', stroke, dur = .22, from = .82, maxW = 660 } = {}) {
  size = Math.min(size, size * maxW / inkW(str.toUpperCase(), size));
  const e = G(g, { x, y, s: from, o: 0 });
  const t = T(e, str.toUpperCase(), { x: 0, y: 0, size, fill, font: SANS, weight: 600, anchor });
  if (stroke) { t.setAttribute('stroke', stroke); t.setAttribute('stroke-width', size / 14); t.setAttribute('paint-order', 'stroke'); t.setAttribute('stroke-linejoin', 'round'); }
  if (t0 <= .01) put(e, { s: 1, o: 1 }); else tw(e, { s: 1, o: 1 }, t0, dur, out);   // there on a beat's first frame
  e._w = inkW(str.toUpperCase(), size);
  return e;
}
// a label: caps on a solid block (Vox's MARY / JESUS chips); not `chip`, which is the engine's own
function label(g, str, x, y, t0, { size = 40, fill = DARK, colour = LIGHT, anchor = 'middle', pad = 18 } = {}) {
  const w = inkW(str.toUpperCase(), size, SANS, 600) + pad * 2, x0 = anchor === 'middle' ? -w / 2 : anchor === 'end' ? -w : 0;
  const e = G(g, { x, y, s: .85, o: 0 });
  rect(e, x0, -size * .95, w, size * 1.3, { fill, rx: 4 });
  T(e, str.toUpperCase(), { x: x0 + pad, y: 0, size, fill: colour, font: SANS, weight: 600 });
  if (t0 <= .01) put(e, { s: 1, o: 1 }); else tw(e, { s: 1, o: 1 }, t0, .18, out);   // there on a beat's first frame
  return e;
}
// lines of a sentence as stacked chips, each popping in turn
function band(g, lines, y, t0, { size = 64, fill = DARK, colour = LIGHT, step = .25, lh = 1.3 } = {}) {
  lines.forEach((l, i) => label(g, l, CX, y + i * size * lh, t0 + i * step, { size, fill, colour }));
}
// a yellow marker swept behind [x, y, w, h], the way the page reads: from the right on a right-to-left (Arabic) page
function marker(g, x, y, w, h, t0, dur = .3) {
  const r = rect(g, x, y, 0, h, { fill: MARK }), rtl = document.documentElement.dir === 'rtl';
  prog(q => { r.setAttribute('width', w * q); if (rtl) r.setAttribute('x', x + w * (1 - q)); }, t0, dur, out);
  return r;
}
// an icon name icons.js lacks says so once, with names that look like it, and draws an empty square
const ICON_MISSED = new Set();
function iconMissed(name) {
  if (ICON_MISSED.has(name)) return; ICON_MISSED.add(name);
  const stem = name.replace(/-fill$/, '').split('-')[0], near = Object.keys(ICONS).filter(k => k.includes(stem)).slice(0, 8);
  console.error(`ico '${name}': not in ICONS (lib/icons.js, Phosphor's fill set)${near.length ? `; near it: ${near.join(', ')}` : ''}`);
}
// a Phosphor icon (fill weight), size px square, centred on (x, y)
function ico(g, name, x, y, size, fill, t0, { from = .5, dur = .25 } = {}) {
  const e = G(g, { x, y, s: from, o: 0 });
  const sv = mk('svg', { x: -size / 2, y: -size / 2, width: size, height: size, viewBox: '0 0 256 256', fill }, e);
  if (!ICONS[name]) iconMissed(name);
  sv.innerHTML = ICONS[name] || '<rect x="48" y="48" width="160" height="160" rx="24" fill="none" stroke="currentColor" stroke-width="16"/>';
  if (t0 === undefined) put(e, { s: 1, o: 1 }); else tw(e, { s: 1, o: 1 }, t0, dur, out);
  return e;
}
// a meme cut-out, h tall, its foot at (x, y); rises in from below
function meme(g, name, x, y, h, t0, { flip = false, rise = 260, dur = .35 } = {}) {
  const w = memeW(name, h), e = G(g, { x, y: y + rise, o: 0 });
  const im = mk('image', { href: `../img/${name}.webp`, x: -w / 2, y: -h, width: w, height: h }, e);
  if (flip) im.setAttribute('transform', 'scale(-1,1)');
  if (t0 <= .01 && rise === 0) put(e, { y, o: 1 }); else tw(e, { y, o: 1 }, t0, dur, out);   // already standing on a beat's first frame
  e._y = y;
  return e;
}
// a rubber stamp slammed on
function stamp(g, str, x, y, t0, { size = 110, colour = RED, r = -9 } = {}) {
  const w = inkW(str, size) + 60, e = G(g, { x, y, r, s: 1.7, o: 0 });
  rect(e, -w / 2, -size * .85, w, size * 1.2, { fill: 'none', stroke: colour, 'stroke-width': size / 11, rx: 10 });
  T(e, str, { y: size * .3, size, fill: colour, font: SANS, weight: 600, anchor: 'middle' });
  tw(e, { s: 1, o: 1 }, t0, .16, out);
  sfx(BEAT_ID, t0, 'bang', 1.4);
  return e;
}
// a number counting up to n over dur; set smaller when its last value is wider than maxW, as word()
function counter(g, n, x, y, t0, { size = 90, fill = DARK, anchor = 'middle', dur = 1.1, pre = '', ticks = true, maxW = 660 } = {}) {
  const fmt = v => Math.round(v).toLocaleString(document.documentElement.lang || 'en');   // 1,000 / 1.000 / ١٬٠٠٠ as the page's language writes it
  size = Math.min(size, size * maxW / inkW(pre + fmt(n), size));
  const t = T(g, pre + '0', { x, y, size, fill, font: SANS, weight: 600, anchor, o: 0 });
  show(t, t0, .1, lin);
  prog(q => { t.textContent = pre + fmt(n * q); }, t0, dur, out);
  if (ticks) for (let k = 0; k < 6; k++) sfx(BEAT_ID, t0 + k * dur / 6, 'tick', .45);
  return t;
}
// a phone-shaped card holding a picture (rounded, black rim)
function phoneCard(g, x, y, w, h, img) {
  const e = G(g, { x, y }), id = 'pc' + (++fxN);
  rect(e, -w / 2 - 10, -h / 2 - 10, w + 20, h + 20, { rx: 34, fill: DARK });
  mk('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 26 }, mk('clipPath', { id }, mk('defs', {}, e)));
  const im = mk('image', { href: `../img/${img}.webp`, x: -w / 2, y: -h / 2, width: w, height: h, preserveAspectRatio: 'xMidYMid slice' }, e);
  im.setAttribute('clip-path', `url(#${id})`);
  return e;
}
// white overlay text the way a travel vlog captions itself
const vlog = (g, str, y, t0) => word(g, str, CX, y, t0, { size: 96, fill: '#fff', stroke: '#000' });
// Pictures lead the voice: every cue lands LEAD s before its word, so a cut (and its 0.2 s swipe) is complete as the
// word is heard. Cutting on the word itself reads as late.
const LEAD = .22;

/* ---------- charts and cards ---------- */
// a grid of icons: n of them, cols across, from (x, y), cell size c, popping in over dur
function icons(g, name, n, cols, x, y, c, colour, t0, dur = .8) {
  const out = [];
  for (let i = 0; i < Math.ceil(n); i++) {
    const e = ico(g, name, x + (i % cols) * c + c / 2, y + Math.floor(i / cols) * c + c / 2, c * .86, colour, t0 + dur * i / Math.ceil(n), { from: .3, dur: .14 });
    out.push(e);
  }
  return out;
}
// a bar growing from a base line: up (v > 0) or down (v < 0), k px per unit
function bar(g, x, base, w, v, k, colour, t0, dur = .5) {
  const b = rect(g, x, base, w, 0, { fill: colour });
  prog(q => { const h = Math.abs(v) * k * q; b.setAttribute('y', v > 0 ? base - h : base); b.setAttribute('height', h); }, t0, dur, out);
  return b;
}
// a picture cut to a rectangle
function clipImg(g, name, x, y, w, h, rx = 0) {
  const id = 'ci' + (++fxN);
  mk('rect', { x, y, width: w, height: h, rx }, mk('clipPath', { id }, mk('defs', {}, g)));
  mk('image', { href: `../img/${name}.webp`, x, y, width: w, height: h, preserveAspectRatio: 'xMidYMid slice' }, g).setAttribute('clip-path', `url(#${id})`);
}
/* an ink price tag */
function priceTag(p, x, y, str, t0, colour = DARK) {
  const g = G(p, { x, y, o: 0, r: -4, s: 1.2 }), w = inkW(str, 80, SERIF, 500) + 90;
  path(g, `M0 0L40 -56H${w}V56H40Z`, { fill: '#f6f1e6', stroke: colour, 'stroke-width': 5 });
  mk('circle', { cx: 36, cy: 0, r: 11, fill: 'none', stroke: colour, 'stroke-width': 5 }, g);
  T(g, str, { x: 66, y: 26, size: 80, fill: colour, font: SERIF, weight: 500 });
  tw(g, { o: 1, s: 1 }, t0, .2, out);
  return g;
}

/* ---------- a series card and an end card (optional) ----------
   A series can say where an episode sits: seriesLit() a few seconds after the hook, the episode's tile lit among the
   others; seriesEnd() at the end, naming the next episode (when CHAPTER.next is set) and the sources. Neither is
   required: a single short has no series card, and its end card is its title and its sources. Gathered from the
   Madness, Pandemic and Apollo 13 shorts (each book's lib/ has its own, drawn its own way). The book fills SERIES in its
   own file: Object.assign(SERIES, { title: 'Apollo 13', sub: 'Three short films', episodes: [['The Ship', 'tile-ship'],
   ['The Fix', 'tile-fix'], …] }), each episode a title and a picture in img/ (an upright crop of its strongest frame). */
const SERIES = { title: '', sub: '', episodes: [] };
// the tiles' size and centres for the number of episodes: one row up to three, else two or three columns
function seriesGrid() {
  const n = SERIES.episodes.length, cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols);
  const h = Math.min(390, (760 - 30 * (rows - 1)) / rows), w = Math.min(h * .565, (720 - 24 * (cols - 1)) / cols);
  return { w, h, at: SERIES.episodes.map((_, i) => [CX + (i % cols - (cols - 1) / 2) * (w + 24), 890 + (Math.floor(i / cols) - (rows - 1) / 2) * (h + 30)]) };
}
function seriesNamed(what, n) {
  if (!SERIES.episodes.length) throw new Error(`${what}: SERIES.episodes is empty: Object.assign(SERIES, { title, sub, episodes: [[title, picture], …] }) in the series' own file`);
  if (!(n >= 1 && n <= SERIES.episodes.length)) throw new Error(`${what}: episode ${n}, but SERIES has ${SERIES.episodes.length} (1..${SERIES.episodes.length})`);
}
// one episode's tile (i from 0): its picture, its number and its title; hidden until shown
function seriesTile(g, i, x, y, w = 220, h = 390) {
  const [title, pic] = SERIES.episodes[i], c = G(g, { x, y, o: 0 });
  rect(c, -w / 2 - 4, -h / 2 - 4, w + 8, h + 8, { rx: 16, fill: DARK });
  if (pic) clipImg(c, pic, -w / 2, -h / 2, w, h, 12);
  rect(c, -w / 2, h / 2 - 70, w, 70, { fill: DARK, opacity: .82 });
  T(c, String(i + 1), { x: -w / 2 + 16, y: -h / 2 + 62, size: 64, fill: LIGHT, font: SANS, weight: 600 });
  const t = title.toUpperCase(), size = Math.min(36, 36 * (w - 24) / inkW(t, 36));
  T(c, t, { x: 0, y: h / 2 - 24, size, fill: LIGHT, font: SANS, weight: 600, anchor: 'middle' });
  return c;
}
// the series card: its title, every episode's tile, and at tLit episode n (from 1) lit and the others dimmed. The card
// pushes in slowly over `push` s: a flat card held still for two seconds measured as a dead frame (still.py)
function seriesLit(s, t0, n, tLit, { push = 3 } = {}) {
  seriesNamed('seriesLit', n);
  const card = G(s, { x: CX, y: H / 2 }), g = G(card, { x: -CX, y: -H / 2 });
  tw(card, { s: 1.05 }, t0, push, lin);
  word(g, SERIES.title, CX, 330, t0, { size: 120, fill: LIGHT });
  if (SERIES.sub) { const e = T(g, SERIES.sub.toUpperCase(), { x: CX, y: 400, size: 34, fill: MUTED, font: SANS, weight: 500, anchor: 'middle', o: 0 });
    e.setAttribute('letter-spacing', '.14em'); show(e, t0 + .1, .25, lin); }
  sfx(BEAT_ID, t0, 'thud', 1);
  const { w, h, at } = seriesGrid();
  const tiles = at.map(([x, y], i) => { const c = seriesTile(g, i, x, y, w, h); put(c, { y: y + 80 }); tw(c, { o: 1, y }, t0 + .2 + i * .1, .3, out); return c; });
  const [x, y] = at[n - 1];
  const rim = put(rect(g, x - w / 2 - 10, y - h / 2 - 10, w + 20, h + 20, { rx: 22, fill: 'none', stroke: MARK, 'stroke-width': 9 }), { o: 0 });
  show(rim, tLit, .15, lin); sfx(BEAT_ID, tLit, 'tick', 1.2);
  tiles.forEach((c, i) => { if (i !== n - 1) tw(c, { o: .3 }, tLit, .3); });
  return tiles;
}
// the end card: the next episode's tile under "Next" while CHAPTER.next is set, else this episode's under the series'
// title (a series' last), or the short's own title when there is no series; then the sources, one line each, smaller
// when long ({ credits: ['Story: …', 'Pictures: …', 'Music: …'] }), with a slow push so it is not a still frame
function seriesEnd(s, t0, n = CHAPTER.number, { credits = [], push = 3.2, next = 'Next' } = {}) {   // next: the word over the next episode, in the film's language
  const series = SERIES.episodes.length > 0;
  if (series) seriesNamed('seriesEnd', n);
  const onward = series && CHAPTER.next && n < SERIES.episodes.length;
  word(s, onward ? next : series ? SERIES.title : CHAPTER.title, CX, 330, t0, { size: 120, fill: onward ? MARK : LIGHT });
  if (series) {
    const c = seriesTile(s, onward ? n : n - 1, CX, 690);
    put(c, { s: .9 }); tw(c, { o: 1, s: 1.1 }, t0 + .1, .4, out);
    tw(c, { s: 1.22 }, t0 + .5, push, lin);
    sfx(BEAT_ID, t0 + .1, 'whoosh', .5);
  }
  credits.forEach((l, i) => {
    const size = Math.min(30, 30 * 700 / inkW(l, 30, SERIF, 400));
    const e = T(s, l, { x: CX, y: (series ? 1050 : 520) + i * 48, size, fill: MUTED, font: SERIF, weight: 400, anchor: 'middle', o: 0 });
    if (!isRTL(l)) e.setAttribute('font-style', 'italic');
    show(e, t0 + .4 + i * .12, .3, lin);
  });
}

// A beat tuple to the engine's beat: BEAT_ID for the helpers' sound effects, and every cue LEAD s early.
const shortsBeat = ([id, title, run, extra]) => ({ id, title, lead: false, ...extra,
  run: (m, D) => { BEAT_ID = id; return run((k, off = 0) => Math.max(0, m(k, off) - LEAD), D); } });

// the fonts must be in before words are measured
const startShorts = () => Promise.all(['600 40px Oswald', '500 40px Oswald', 'italic 400 40px "EB Garamond"', '400 40px "EB Garamond"', '500 40px "EB Garamond"']
  .map(f => document.fonts.load(f))).then(boot);
