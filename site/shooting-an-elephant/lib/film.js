/* film.js — the documentary kit: found pictures, line drawings, words and maps on the engine's beat clock.
   This is the book's own copy: its look is set in lib/book.css (colours) and lib/fonts.css; add the film's recurring
   pieces at the end. Every helper is a pure function of the beat clock, so pause, seek, ?beat=N&t=S and export.py agree.
   Pictures are img/<name>.webp with their sizes in ART (img/art.js, from prep.py); traced drawings are LINES (lib/lines.js,
   from trace.py); clips are FRAMES (img/frames.js, from frames.py), or a film clip played live (clip(): img/<name>.mp4).
   The fonts must be loaded before boot(): words are measured on a canvas (chapter.html does this). */
'use strict';
/* ---------- the look ---------- */
// titles and key words; quotes and captions. Neither face has Arabic letters: an Arabic word takes the face after it
const KEY = '"Oswald", "Arial Narrow", "Segoe UI", "SF Arabic", "Geeza Pro", "Noto Sans Arabic", sans-serif',
  SER = '"EB Garamond", Georgia, "Noto Naskh Arabic", "Traditional Arabic", "Times New Roman", serif';
// colours from lib/book.css (read by the engine into COL, or with bookSetting): ink on the ground, the accent, captions,
// a document's paper, ink on paper, a document's heading
const CREAM = COL.chalk, SOFT = COL.dim, HOT = bookSetting('--accent') || '#f08a4b', PAPER = bookSetting('--paper') || CREAM,
  INK = bookSetting('--paper-ink') || '#3a2a24', STAMP = bookSetting('--stamp') || '#7a1a20';
// the captions (C, and export.py --captions) sit in the stage's bottom quarter: words of the film's own stay above
// this line, as the map kit's labels do (its safe box ends at SH - 230)
const CAPTION_TOP = SH - 230;

// a picture's [width, height] from ART (img/art.js, from prep.py). A name ART lacks (a picture added or resized by hand)
// warns once, by name, and stands in at 16:9, so its beat still draws and check.py lists the warning
const ART_MISSED = new Set();
function artSize(name) {
  if (typeof ART !== 'undefined' && ART[name]) return ART[name];   // looked up when a beat builds: art.js may load after the kit
  if (!ART_MISSED.has(name)) { ART_MISSED.add(name); console.warn(`no '${name}' in ART (img/art.js): prep.py writes each picture's size there; one made by hand needs its [width, height]`); }
  return [1600, 900];
}
// a picture from img/: centred on (x, y), h or w in stage px; `at` makes it enter (from offset dx, dy) at that time
function pic(p, name, { x = 800, y = 450, h = 600, w, r = 0, s = 1, at, from = [0, 40], dur = .9, o = 1, back = false } = {}) {
  const sz = artSize(name);
  const g = G(p, at === undefined ? { x, y, r, s, o } : { x: x + from[0], y: y + from[1], r, s, o: 0 });
  const k = w ? w / sz[0] : h / sz[1], W = sz[0] * k, H = sz[1] * k;
  if (back) mk('rect', { x: -W / 2 + 4, y: -H / 2 + 4, width: W - 8, height: H - 8, fill: COL.board }, g);   // a solid line drawing (a door)
  mk('image', { href: `../img/${name}.webp`, x: -W / 2, y: -H / 2, width: W, height: H }, g);
  g._w = W; g._h = H; g._x = x; g._y = y;
  if (at !== undefined) tw(g, { x, y, o }, at, dur, out);
  return g;
}
const leave = (g, t0, dx = 0, dy = 0, dur = .7) => tw(g, { x: g._x + dx, y: g._y + dy, o: 0 }, t0, dur, io);
const push = (g, t0, t1, s1 = 1.06, dx = 0, dy = 0) => tw(g, { s: s1, x: g._x + dx, y: g._y + dy }, t0, t1 - t0, lin);   // slow Ken Burns
// one picture turning into another in place (a figure changing era)
const dissolve = (a, b, t0, dur = 1.2) => { hide(a, t0, dur, lin); show(b, t0, dur, lin); };

// a line drawing traced into strokes (LINES[name] from trace.py): drawn on stroke by stroke over `draw` s, or shown whole
// a drawing or clip a page has not loaded, or a name its file lacks: an error naming the file, the names it has and the
// script that writes it, instead of "LINES is not defined" or "reading 'box'"
function kitEntry(table, what, name, file, script) {
  const T_ = window[table];
  if (!T_) throw new Error(`${what}('${name}'): no ${table}: load ../${file} in the chapter (${script} writes it; chapter.html has the line)`);
  if (!T_[name]) throw new Error(`${what}: no '${name}' in ${table} (${file}: ${Object.keys(T_).join(', ') || 'empty'}); ${script} adds it`);
  return T_[name];
}
function traced(p, name, { x = 800, y = 450, h = 600, at = 0, draw: dd = 0, o = 1, flip = false } = {}) {
  const L = kitEntry('LINES', 'traced', name, 'lib/lines.js', 'trace.py'), [x0, y0, x1, y1] = L.box, k = h / (y1 - y0);
  const g = G(p, { x, y, o: dd ? 1 : 0 });
  const inner = mk('g', { transform: `scale(${flip ? -k : k},${k}) translate(${-(x0 + x1) / 2},${-(y0 + y1) / 2})` }, g);
  const total = L.l.reduce((a, b) => a + b, 0);
  let acc = 0;
  L.p.forEach((d, i) => {
    const e = path(inner, d, { stroke: CREAM, 'stroke-width': 2.4 / k }, dd ? { d: 0 } : {});
    if (dd) { draw(e, at + dd * acc / total, Math.max(.04, dd * L.l[i] / total), lin); acc += L.l[i]; }
  });
  if (!dd) tw(g, { o }, at, .6);
  g._x = x; g._y = y; g._h = h;
  return g;
}
// words in a font measured on a canvas (fonts are loaded before boot)
const CTX = document.createElement('canvas').getContext('2d');
const wid = (str, size, font, style = '', weight = 400) => { CTX.font = `${style} ${weight} ${size}px ${font}`; return CTX.measureText(str).width; };

// big condensed word(s). One wider than maxW (the frame less 80 px a side) is set smaller to fit, as the shorts kit's
// word() is; one still past the frame's edge where it stands shows in check.py
function key(p, str, x, y, t0, { size = 96, fill = CREAM, anchor = 'middle', from = 24, o = 1, maxW = SW - 160 } = {}) {
  const ls = isRTL(str) ? 0 : .02;   // Arabic letters join: no spacing between them
  size = Math.min(size, size * maxW / (wid(str.toUpperCase(), size, KEY, '', 600) * (1 + ls)));
  const e = T(p, str.toUpperCase(), { x, y: y + from, size, fill, font: KEY, weight: 600, anchor, o: 0 });
  e.setAttribute('letter-spacing', `${ls}em`);
  e._w = wid(str.toUpperCase(), size, KEY, '', 600) * (1 + ls);
  tw(e, { y, o }, t0, .55, out);
  return e;
}
// a line struck through a key word (the word's own width)
function strike(p, e, x, y, t0, size, anchor = 'middle') {
  const x0 = anchor === 'middle' ? x - e._w / 2 : anchor === 'end' ? x - e._w : x;
  return line(p, `M${x0 - 16} ${y - size * .32}H${x0 + e._w + 16}`, t0, .4, Math.max(5, size / 12), { stroke: HOT });
}
// serif lines typed word by word between t0 and t1 (Chinese, Japanese and Korean characters one by one). The anchor is
// where the line sits (start: its left end at x). A right-to-left line (Arabic) is one text with a <tspan> a word, so
// the browser orders it (a Latin name or x + 3 = 7 inside it keeps its own order) and each word still appears in its
// turn, from the right; it is upright, since Arabic has no italic. mark: words of a Latin line to overprint in the
// accent, a copy under the word a little out of register (Shooting an Elephant's red); a mark word no line has is an
// error naming the line's words
const CJK = /[⺀-鿿가-힯豈-﫿＀-￯]|[^⺀-鿿가-힯豈-﫿＀-￯]+/g;
function say(p, lines, x, y, t0, t1, { size = 44, fill = CREAM, italic = true, anchor = 'start', lh = 1.3, weight = 400, mark = [] } = {}) {
  const g = G(p, {}), words = [], bare = w => w.replace(/[^\p{L}']/gu, '');
  lines.forEach((ln, i) => {
    const rtl = isRTL(ln), it = italic && !rtl, style = it ? 'italic' : '', sp = wid(' ', size, SER, style, weight);
    if (rtl) {
      const line = T(g, '', { x, y: y + i * size * lh, size, fill, font: SER, weight, anchor });
      // an isolated expression (ltrMaths) is one word, so its isolate opens and closes in one <tspan>
      rtlText(ln).split(' ').reduce((ws, w) => (ws.length && /\u2066[^\u2069]*$/.test(ws.at(-1)) ? ws[ws.length - 1] += ' ' + w : ws.push(w), ws), [])
        .forEach((word, j) => {
        if (j) line.append(' ');
        (word.match(CJK) || ['']).forEach(w => {
          const e = mk('tspan', { 'fill-opacity': 0 }, line);
          e.textContent = w; words.push(e);
        });
      });
      return;
    }
    const W = wid(ln, size, SER, style, weight);
    let cx = anchor === 'middle' ? x - W / 2 : anchor === 'end' ? x - W : x;
    ln.split(' ').forEach(word => (word.match(CJK) || ['']).forEach((w, j, ws) => {
      const e = T(g, w, { x: cx, y: y + i * size * lh, size, fill, font: SER, weight, o: 0 });
      if (it) e.setAttribute('font-style', 'italic');
      if (mark.includes(bare(w))) {
        e._red = T(g, w, { x: cx + 3, y: y + i * size * lh + 2, size, fill: HOT, font: SER, weight, o: 0 });
        if (it) e._red.setAttribute('font-style', 'italic');
        g.insertBefore(e._red, e);
      }
      words.push(e); cx += wid(w, size, SER, style, weight) + (j === ws.length - 1 ? sp : 0);
    }));
  });
  const missed = mark.filter(w => !words.some(e => bare(e.textContent) === w));
  if (missed.length) console.error(`say: no ${missed.map(w => `'${w}'`).join(', ')} to mark in "${lines.join(' / ')}" (its words: ${[...new Set(words.map(e => bare(e.textContent)))].join(', ')})`);
  const chars = words.map(e => e.textContent.replace(/[\u200E\u200F\u2066\u2069]/g, '').length + 1), all = chars.reduce((a, b) => a + b, 0);
  let acc = 0;
  words.forEach((e, i) => {
    const at = t1 === t0 ? t0 : t0 + (t1 - t0) * acc / all;
    if (e.tagName === 'tspan') prog(q => e.setAttribute('fill-opacity', q), at, .25, lin); else { show(e, at, .25, lin); if (e._red) show(e._red, at, .25, lin); }
    acc += chars[i];
  });
  return g;
}
// a small caption under a picture (a credit or a name tag); one under CAPTION_TOP, where the captions go, is said in
// the console (check.py lists it): put the credit beside the picture, or the picture higher
function tag(p, str, x, y, t0, { size = 24, anchor = 'start', fill = SOFT } = {}) {
  if (y > CAPTION_TOP) console.warn(`tag '${str}' at y ${Math.round(y)}, under the captions (below ${CAPTION_TOP}): move it up or beside its picture`);
  const e = T(p, str, { x, y, size, fill, font: SER, anchor, o: 0 });
  if (!isRTL(str)) e.setAttribute('font-style', 'italic');   // Arabic has no italic
  show(e, t0, .5);
  return e;
}
// the era at the top left, like a chapter opener: the year in italic, a hairline, the place or topic in spaced capitals.
// Cream on the film's ground; over a paper map give fill: MAP_COL.ink (the year keeps the accent unless `year` is set),
// or a ground: COL.board for a band of the film's ground behind it. An Arabic topic puts the chip at the top right, where
// an Arabic page starts, upright and unspaced (Arabic letters join and have no italic)
function dateChip(p, year, topic, t0 = .2, { fill = CREAM, year: yc = HOT, ground, size = 26 } = {}) {
  const rtl = isRTL(topic), s = rtl ? -1 : 1, anchor = rtl ? 'end' : 'start', ys = rtl ? '' : 'italic';
  const g = G(p, { x: rtl ? SW - 80 : 80, y: 112, o: 0 });
  const ls = rtl ? 0 : .28;
  const tw_ = wid(topic.toUpperCase(), size, SER) + [...topic.toUpperCase()].length * ls * size + 8;   // measured, plus the spacing each letter adds
  const bw = Math.max(220, tw_, wid(year, 72, SER, ys)) + 56;
  if (ground) mk('rect', { x: rtl ? 28 - bw : -28, y: -78, width: bw, height: 104 + size * 1.6, fill: ground, opacity: .94 }, g);
  const ye = T(g, year, { size: 72, font: SER, weight: 400, fill: yc, anchor });
  if (ys) ye.setAttribute('font-style', ys);
  const rule = path(g, `M${s * 3} 22H${s * Math.max(220, tw_)}`, { stroke: fill, 'stroke-width': 1.4 }, { d: 0 });
  T(g, topic.toUpperCase(), { x: s * 3, y: 34 + size * .92, size, font: SER, weight: 400, fill, anchor }).setAttribute('letter-spacing', `${ls}em`);
  tw(g, { o: 1 }, t0, .6); draw(rule, t0 + .2, .6);
  return g;
}
// cream line, drawn on
const line = (p, d, t0, dur = .8, w = 3, extra = {}) => { const e = path(p, d, { stroke: CREAM, 'stroke-width': w, ...extra }, { d: 0 }); draw(e, t0, dur); return e; };
// wavy water lines that flow forever (pure function of the beat clock); amp may be a function of t
function water(p, y0, D, { rows = 3, amp = 8, len = 1700, x0 = -50, gap = 26, o = .75 } = {}) {
  const g = G(p, { o: 0 }); tw(g, { o }, 0, .6);
  const ps = [...Array(rows)].map((_, i) => path(g, '', { stroke: CREAM, 'stroke-width': 2.2 }));
  clockRun(t => { const a = typeof amp === 'function' ? amp(t) : amp; ps.forEach((e, i) => {
    let d = ''; for (let x = 0; x <= len; x += 20) d += `${x ? 'L' : 'M'}${x0 + x} ${(y0 + i * gap * (a / 8) ** .5 + a * Math.sin(x / 70 + t * 1.6 + i)).toFixed(1)}`;
    e.setAttribute('d', d);
  }); }, D, { tail: true });
  return g;
}
// something that bobs on the water (a boat); x may follow a function of t
const bob = (g, D, a = 6, xf) => clockRun(t => put(g, { y: g._y + a * Math.sin(t * 1.6), r: 1.5 * Math.sin(t * 1.1), ...(xf ? { x: xf(t) } : {}) }), D, { tail: true });
const span01 = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const smooth01 = q => q * q * (3 - 2 * q);
// a speech balloon, cream outline, its tail to (tx, ty)
function balloon(p, x, y, w, h, tx, ty, t0) {
  const bx = Math.min(Math.max(tx, x + 60), x + w - 100);
  const d = `M${x + 30} ${y}H${x + w - 30}Q${x + w} ${y} ${x + w} ${y + 30}V${y + h - 30}Q${x + w} ${y + h} ${x + w - 30} ${y + h}H${bx + 40}L${tx} ${ty}L${bx} ${y + h}H${x + 30}Q${x} ${y + h} ${x} ${y + h - 30}V${y + 30}Q${x} ${y} ${x + 30} ${y}Z`;
  return line(p, d, t0, .7, 3);
}
// a field of dots: positions from a fixed seed so every replay is the same
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function dots(p, n, box, r, seed, fill = CREAM) {
  const R = rng(seed), g = G(p, {});
  return { g, el: [...Array(n)].map(() => mk('circle', { cx: box[0] + R() * box[2], cy: box[1] + R() * box[3], r, fill }, g)).map(e => put(e, { o: 0 })) };
}
// close-ups inside a print as their words are spoken: shots [[mark, fx, fy, label, zoom]], fx/fy the point in the picture
// (0..1 of the picture inside its border); a band names each one; back to the whole after. The view stays inside the
// picture, so a point near its edge, or a picture narrower than the frame at that zoom, cannot be centred: the console
// says so for each such shot (check.py lists it), with the zoom that would reach the point. { ground: true } goes to
// the point anyway and lets the film's ground show beside the picture. The band sits centred, at the top for a low
// subject, else at y `low` (above the captions); { follow: true } moves it across under the subject and to the top for
// a high one too (Shooting an Elephant, which sets low: 820)
function closeups(p, g, name, shots, m, tBack, home, { ground = false, follow = false, low = CAPTION_TOP - 40 } = {}) {
  const [W, H] = artSize(name), k = g._w / W, iw = (W - 112) * k, ih = (H - 112) * k;   // a print's picture sits 56 px in
  // the farthest the view's centre can go from the picture's centre and keep the frame filled (none when it is narrower)
  const clamp = (v, lim) => ground ? v : lim <= 0 ? 0 : Math.max(-lim, Math.min(lim, v));
  shots.forEach(([mark, fx, fy, label, Z = 3], i) => {
    const wx = (fx - .5) * iw, wy = (fy - .5) * ih, dx = clamp(wx, iw / 2 - 800 / Z), dy = clamp(wy, ih / 2 - 450 / Z), t0 = m(mark) - .15;
    if (Z * Math.abs(wx - dx) > 48 || Z * Math.abs(wy - dy) > 27) {   // more than 3 % of the frame off the point
      const need = Math.max(Math.abs(wx) < iw / 2 ? 800 / (iw / 2 - Math.abs(wx)) : Infinity, Math.abs(wy) < ih / 2 ? 450 / (ih / 2 - Math.abs(wy)) : Infinity);
      console.warn(`closeups '${label}' on ${name}: the view stops ${Math.round(Z * Math.hypot(wx - dx, wy - dy))} px short of the point, `
        + `at the picture's edge (zoom ${Z}): ${isFinite(need) ? `a zoom of ${need.toFixed(1)} reaches it, or ` : ''}pass { ground: true } to go there with the ground beside the picture`);
    }
    tw(g, { s: Z, x: 800 - Z * dx, y: 450 - Z * dy, r: 0 }, t0, .35, out);
    // the band at the top for a low subject (or, following, a high one), else low; following, under the subject itself
    // (the view may stop short of centring a subject near the picture's edge)
    const lw = wid(label.toUpperCase(), 72, KEY, '', 600) + 70, sx = 800 + Z * (wx - dx);
    const l = G(p, { x: follow ? Math.max(lw / 2 + 30, Math.min(1570 - lw / 2, sx)) : 800, y: fy > .7 || (follow && fy < .45) ? 130 : low, o: 0 });
    mk('rect', { x: -lw / 2, y: -68, width: lw, height: 92, fill: COL.board }, l);
    T(l, label.toUpperCase(), { y: 0, size: 72, font: KEY, weight: 600, fill: CREAM, anchor: 'middle' });
    show(l, t0, .12);
    hide(l, i < shots.length - 1 ? m(shots[i + 1][0]) - .15 : tBack, .15);
  });
  if (home) tw(g, { s: 1, ...home }, tBack, .8, soft);   // no home: stay on the last close-up
}
// a generated clip as cream-line frames on one sprite sheet (frames.py), played on the beat clock from t0:
// the frame is a pure function of the time, so pausing, seeking and the export all show the same picture
function anim(p, name, { x = 800, y = 450, size = 600, at = 0, t0 = at, D, o = 1 } = {}) {
  const F = kitEntry('FRAMES', 'anim', name, 'img/frames.js', 'frames.py'), rows = Math.ceil(F.n / F.cols);
  const g = G(p, { x, y, o: 0 });
  const v = mk('svg', { x: -size / 2, y: -size / 2, width: size, height: size, viewBox: `0 0 ${F.fw} ${F.fh}` }, g);
  mk('image', { href: `../img/${name}-sheet.webp`, width: F.cols * F.fw, height: rows * F.fh }, v);
  let last = -1;
  clockRun(t => {
    const f = Math.max(0, Math.min(F.n - 1, Math.floor((t - t0) * F.fps)));
    if (f !== last) { last = f; v.setAttribute('viewBox', `${(f % F.cols) * F.fw} ${Math.floor(f / F.cols) * F.fh} ${F.fw} ${F.fh}`); }
  }, D, { tail: true });
  tw(g, { o }, at, .8);
  return g;
}
// an old document: paper, lines of ink, a label
function doc(p, label, x, y, r, t0, seed) {
  const R = rng(seed), g = G(p, { x: x - 700, y, r, o: 0 });
  mk('rect', { x: -150, y: -200, width: 300, height: 400, fill: PAPER, stroke: '#cdbfa6' }, g);
  for (let i = 0; i < 13; i++) {
    const yy = -130 + i * 24, ww = 160 + R() * 70;
    path(g, `M-118 ${yy}q${ww / 4} ${-3 + R() * 6} ${ww / 2} 0t${ww / 2} 0`, { stroke: INK, 'stroke-width': 2 });
  }
  T(g, label.toUpperCase(), { y: -160, size: 22, font: KEY, weight: 600, fill: STAMP, anchor: 'middle' }).setAttribute('letter-spacing', isRTL(label) ? '0' : '.06em');
  tw(g, { x, o: 1 }, t0, .8, out);
  g._x = x; g._y = y;
  return g;
}
// a point moving along a polyline [[x, y], …] as q goes 0..1
function along(pts, q) {
  const seg = pts.slice(1).map((b, i) => Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1])), L = seg.reduce((a, b) => a + b, 0);
  let d = q * L, i = 0;
  while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
  const f = seg[i] ? d / seg[i] : 0, a = pts[i], b = pts[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

// a video clip (img/<name>.mp4, muted) on the beat clock: it plays while the film plays and follows every pause and seek;
// held on its last frame after it ends. shortcut: export.py seeks frame by frame without waiting for the video to decode,
// so an exported clip may lag a frame; check the export, and render the clip as frames if it shows.
function clip(p, name, D, { x = 800, y = 450, w = 1600, h = 900, at = 0, o = 1, dur = .8 } = {}) {
  const g = G(p, { x, y, o: 0 });
  const fo = mk('foreignObject', { x: -w / 2, y: -h / 2, width: w, height: h }, g);
  const v = document.createElement('video');
  Object.assign(v, { src: `../img/${name}.mp4`, muted: true, playsInline: true, preload: 'auto' });
  v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
  v.style.cssText = 'display:block;width:100%;height:100%;object-fit:cover';
  fo.appendChild(v);
  clockRun(t => {
    const want = Math.max(0, Math.min((v.duration || 1e4) - .05, t - at));
    const running = P.playing && !P.waiting && t >= at && want < (v.duration || 1e4) - .05;
    if (running) {
      if (v.paused) v.play().catch(() => {});
      v.playbackRate = P.rate;
      if (Math.abs(v.currentTime - want) > .25) v.currentTime = want;
    } else {
      if (!v.paused) v.pause();
      if (Math.abs(v.currentTime - want) > .04) v.currentTime = want;
    }
  }, D, { tail: true });
  // the beat clock stops while the film is paused, so the clock alone cannot stop the video: watch it every frame,
  // and let it go once a seek has rebuilt the scene and taken it off the page
  const watch = () => {
    if (!v.isConnected) { v.pause(); v.removeAttribute('src'); v.load(); return; }
    if ((!P.playing || P.waiting) && !v.paused) v.pause();
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  tw(g, { o }, at, dur, lin);
  g._x = x; g._y = y; g._w = w; g._h = h;
  return g;
}

// a picture with its credit or name under it, and a quote typed beside it (an epigraph): portrait left, the quote large
function epigraph(p, name, who, lines, tin, tq, tq1, tout) {
  const g = G(p, {});
  pic(g, name, { x: 330, y: 430, h: 440, r: -2, at: tin, from: [-500, 0] });
  tag(g, who, 330, 690, tin + .5, { anchor: 'middle', size: 30, fill: CREAM });
  say(g, lines, 620, 330, tq, tq1, { size: 62 });
  if (tout !== undefined) tw(g, { x: -200, o: 0 }, tout, .7, io);
  return g;
}

// an interactive moment: a beat's ask that waits for the reader to act n times (a click on the stage, Space or Enter)
// and then lets the film go on, `after` s after the last act. start() runs at each start of the beat and returns its
// handlers, all optional: act(k) on the k-th act (a flash, a bang: answer at once), move(e) on every pointer move while
// waiting, frame() every frame while waiting, end() once the moment is over. Acts count only while the page waits
// (P.waiting, once the narration and the beat's tweens are over); a step back or a replay (P.gen changes) removes the
// listeners and calls end() without done(). hint is a line at the stage's foot while it waits, cursor the stage's
// cursor then ('none' for a sight that is its own cursor). Shooting an Elephant's fireAsk is built on it
function moment(n, start, { hint = '', after = .5, cursor = '' } = {}) {
  if (!(n >= 1) || typeof start !== 'function') throw new Error(`moment(${n}, …): n is how many acts (1 or more) and start a function returning { act, move, frame, end }`);
  return done => {
    const gen = P.gen, stage = document.getElementById('stage');   // gen: this start of the beat (a replay is another)
    let k = 0, alive = true;
    const line = hint && mk('text', { x: 800, y: 870, 'text-anchor': 'middle', 'font-family': SER, 'font-style': 'italic', 'font-size': 34, fill: CREAM, opacity: 0 }, stage);
    if (line) line.textContent = hint;
    const on = start() || {};
    const act = () => {
      if (!alive || P.gen !== gen || !P.waiting) return;
      on.act?.(++k);
      if (k >= n) { end(); setTimeout(() => { if (P.gen === gen) done(); }, after * 1000); }
    };
    const key = e => { if ((e.key === ' ' || e.key === 'Enter') && P.waiting && P.gen === gen) { e.preventDefault(); e.stopPropagation(); act(); } };
    const move = e => { if (P.waiting) on.move?.(e); };   // the whole window: leaving the player keeps the last move
    const end = () => {
      alive = false; stage.style.cursor = '';
      stage.removeEventListener('click', act); removeEventListener('pointermove', move); removeEventListener('keydown', key, true);
      if (line) line.remove();
      on.end?.();
    };
    stage.addEventListener('click', act); addEventListener('pointermove', move); addEventListener('keydown', key, true);
    const tick = () => {
      if (!alive) return;
      if (P.gen !== gen) { end(); return; }
      stage.style.cursor = P.waiting ? cursor : '';
      if (P.waiting) { if (line) line.setAttribute('opacity', .9); on.frame?.(); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
}

/* ---------- this film's own pieces ---------- */
// where the reader aimed before firing: the sight's picture follows the mouse (heavily, as a rifle does) until the
// first click, and the shot keeps that aim on every replay of the opening
const AIM = { x: 0, y: 0, tx: 0, ty: 0, lim: [260, 170] };
function aimable(view) {
  const wrap = mk('g', {}, view);
  const set = () => wrap.setAttribute('transform', `translate(${AIM.x.toFixed(1)},${AIM.y.toFixed(1)})`);
  set();
  if (P.started) return wrap;
  const cover = $('cover');
  addEventListener('pointermove', e => {   // the whole window: leaving the player holds the aim at its edge
    if (P.started) return;
    const r = cover.getBoundingClientRect(), bb = wrap.getBBox(), R_ = 330, m_ = 40;   // the sight's circle (SIGHT.r) and the print border
    // the picture may move only as far as it still fills the sight
    const span = (lo, size, c) => { const a0 = c + R_ - (lo + size) + m_, a1 = c - R_ - lo - m_; return a0 <= a1 ? [a0, a1] : [0, 0]; };
    const [sx, sy] = [span(bb.x, bb.width, 800), span(bb.y, bb.height, 430)];
    const mx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - .5) * 2)), my = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - .5) * 2));
    AIM.tx = (sx[0] + sx[1]) / 2 - mx * (sx[1] - sx[0]) / 2; AIM.ty = (sy[0] + sy[1]) / 2 - my * (sy[1] - sy[0]) / 2;
  });
  const step = () => {
    if (P.started) return;
    AIM.x += (AIM.tx - AIM.x) * .2; AIM.y += (AIM.ty - AIM.y) * .2;
    set(); requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return wrap;
}

/* ---------- cut-outs: silhouettes drawn as SVG paths (lib/shapes.js, from tools/shooting-an-elephant/vectorize.py) ----------
   Near-black card with a thin cream rim, its edges cut a little unevenly (feDisplacementMap) and, where a scene holds,
   "boiling": three roughening filters with different noise seeds swapped twelve times a second. A paper grain, drawn
   once on a canvas, lies over the whole stage so the drawings and the photographs share one surface. */
(() => {
  const svg = document.getElementById('stage'), defs = mk('defs', {}, svg);
  [4, 11, 23].forEach((seed, i) => {
    const f = mk('filter', { id: `rough${i}`, x: '-5%', y: '-5%', width: '110%', height: '110%' }, defs);
    mk('feTurbulence', { type: 'fractalNoise', baseFrequency: .035, numOctaves: 3, seed, result: 'n' }, f);
    mk('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 4 }, f);
  });
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const cx = c.getContext('2d'), im = cx.createImageData(256, 256);
  let s = 1926;
  for (let i = 0; i < im.data.length; i += 4) { s = s * 16807 % 2147483647; const v = 175 + s % 80; im.data[i] = im.data[i + 1] = v; im.data[i + 2] = v - 12; im.data[i + 3] = (s >> 7) % 30; }
  cx.putImageData(im, 0, 0);
  const pat = mk('pattern', { id: 'grain', width: 256, height: 256, patternUnits: 'userSpaceOnUse' }, defs);
  mk('image', { href: c.toDataURL(), width: 256, height: 256 }, pat);
  mk('rect', { width: 1600, height: 900, fill: 'url(#grain)', 'pointer-events': 'none' }, svg);   // after #scene: over every picture
})();
const CARD = '#07100b';
// a filter that boils on the beat clock while the element is up
const boil = (e, D) => clockRun(t => e.setAttribute('filter', `url(#rough${Math.floor(t * 12) % 3})`), D, { tail: true });
// a silhouette from SHAPES standing on (x, base), h high (rotation is about its feet); `at` makes it enter from `from`;
// foot(fx, fy) gives a point of the shape (0..1 of its box) on stage
function cutout(p, name, x, base, h, { flip = false, o = 1, at, from = [0, 30], dur = .4, D, rim = 2.6, rough = true } = {}) {
  const S = SHAPES[name], k = h / S.h;
  const g = G(p, at === undefined ? { x, y: base, o } : { x: x + from[0], y: base + from[1], o: 0 });
  const inner = mk('g', { transform: `scale(${flip ? -k : k},${k}) translate(${-S.w / 2},${-S.h})` }, g);
  const e = mk('path', { d: S.d, fill: CARD, 'fill-rule': 'evenodd', stroke: CREAM, 'stroke-width': rim * 2 / k, 'paint-order': 'stroke', 'stroke-linejoin': 'round' }, inner);
  if (rough) { e.setAttribute('filter', 'url(#rough0)'); if (D) boil(e, D); }
  if (at !== undefined) tw(g, { x, y: base, o }, at, dur, out);
  g._x = x; g._y = base; g._h = h; g._w = S.w * k;
  g.foot = (fx, fy) => [x + (flip ? -1 : 1) * (fx - .5) * S.w * k, base - (1 - fy) * S.h * k];
  return g;
}
// a key word with a betel-red copy under it, a little out of register, like a second printing colour
function keyRed(p, str, x, y, t0, opts = {}) {
  key(p, str, x + 4, y + 3, t0, { ...opts, fill: HOT });
  return key(p, str, x, y, t0, opts);
}
// typed words with a betel-red copy under them, out of register (as keyRed); one group, so it can be hidden as one
function sayRed(p, lines, x, y, t0, t1, opts = {}) {
  const g = G(p, {});
  say(g, lines, x + 3, y + 2, t0, t1, { ...opts, fill: HOT });
  say(g, lines, x, y, t0, t1, opts);
  return g;
}
