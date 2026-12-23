/* paper.js — a paper-cutout stop-motion kit on top of the engine.
   Sets are baked bitmaps (img/sets/, from SKILL/scripts/bake_sets.py or painted.py); puppets are live SVG pieces with the
   same paper filter. Everything moves on a 12 fps clock (on twos), each frame with its own small hand jitter, so
   pause, seek and ?beat=N&t=S show exactly the frame a viewer would see. */
'use strict';
const FPS = 12;

// Filters, mouths and patterns live in their own hidden SVG: the engine clears the scene at every beat.
const PAPER_DEFS = `<defs>
  <filter id="paper" x="-15%" y="-15%" width="130%" height="135%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3" result="warp"/>
    <feDisplacementMap in="SourceGraphic" in2="warp" scale="3.5" xChannelSelector="R" yChannelSelector="G" result="cut"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="3" seed="7" result="fib"/>
    <feColorMatrix in="fib" type="matrix" values="0 0 0 0 .25  0 0 0 0 .17  0 0 0 0 .08  .5 0 0 0 -.14" result="tint"/>
    <feComposite in="tint" in2="cut" operator="in" result="grain"/>
    <feMerge result="tex"><feMergeNode in="cut"/><feMergeNode in="grain"/></feMerge>
    <feDropShadow in="tex" dx="2.5" dy="3.5" stdDeviation="2.2" flood-color="#2a1608" flood-opacity=".38"/>
  </filter>
  <pattern id="check" width="10" height="10" patternUnits="userSpaceOnUse">
    <rect width="10" height="10" fill="#f6efe0"/><rect width="5" height="5" fill="#c8322f"/><rect x="5" y="5" width="5" height="5" fill="#c8322f"/>
  </pattern>
  <g id="mX"><path d="M-8,-1 Q0,6 8,-1" fill="none" stroke="#5a2a1e" stroke-width="2.6" stroke-linecap="round"/></g>
  <g id="mA"><path d="M-7,1 L7,1" fill="none" stroke="#5a2a1e" stroke-width="2.6" stroke-linecap="round"/></g>
  <g id="mB"><ellipse rx="6.5" ry="2.6" fill="#6b1f1f"/></g>
  <g id="mC"><ellipse rx="7" ry="4.6" fill="#6b1f1f"/><ellipse cy="2.6" rx="4" ry="1.8" fill="#e07a78"/></g>
  <g id="mD"><path d="M-9,-3 Q0,-5 9,-3 Q8,9 0,10 Q-8,9 -9,-3Z" fill="#6b1f1f"/><ellipse cy="6.5" rx="5" ry="2.6" fill="#e07a78"/></g>
  <g id="mE"><ellipse rx="5" ry="6" fill="#6b1f1f"/></g>
  <g id="mF"><circle r="3.6" fill="#6b1f1f"/></g>
  <g id="mG"><ellipse rx="6.5" ry="2.6" fill="#6b1f1f"/><path d="M-5,-1.5 h10" stroke="#f6efe0" stroke-width="2"/></g>
  <g id="mchew"><path d="M-7,1 Q0,-3 7,1" fill="none" stroke="#5a2a1e" stroke-width="2.6" stroke-linecap="round"/></g>
  <g id="mH"><ellipse rx="6" ry="3.8" fill="#6b1f1f"/><ellipse cy="-1" rx="2.6" ry="1.6" fill="#e07a78"/></g>
  <!-- the camera's vignette: its corners darkened to the paper-vignette setting in lib/book.css, else .45 (a pale book: .2); no double hyphen in an XML comment -->
  <radialGradient id="vignette" cx="50%" cy="45%" r="75%"><stop offset="60%" stop-color="#1e0f05" stop-opacity="0"/><stop offset="100%" stop-color="#1e0f05" stop-opacity="${bookSetting('--paper-vignette') || .45}"/></radialGradient>
</defs>`;
document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${PAPER_DEFS}</svg>`);
// The exposure flicker is an HTML layer over the stage: changing it every frame inside the SVG would repaint the whole picture.
const FLICKER = document.getElementById('stage').insertAdjacentElement('afterend', Object.assign(document.createElement('div'),
  { style: `position:absolute;left:0;top:0;width:${SW}px;height:${SH}px;background:#000;opacity:0;pointer-events:none;will-change:opacity` }));

// Seeded noise in [-1, 1]: the same frame always gets the same jitter.
function jit(f, k) { let h = Math.imul(f * 374761393 + k * 668265263, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; }
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const span = (t, a, b) => ease((t - a) / (b - a));

// draw(q, f) runs once per 12 fps frame with q the frame's time; a pure function of time, like every beat clock.
// It runs to the beat's end, through the engine's hold after D (HOLD s), so a scene poses sensibly for q up to D + HOLD.
// D is the beat's narration end on its own clock, the scene's pre already in it (the engine passes pre + clip): a
// moment `pre + D - x` lies past the end and never shows. stopClock draws the first frame as soon as it is called.
function stopClock(D, draw) { let last = null; clockRun(t => { const f = Math.floor(t * FPS + 1e-6); if (f === last) return; last = f; draw(f / FPS, f); }, D, { tail: true }); }

/* ---------- camera over a baked set ----------
   A view {x, y, z} is the world point at the frame's centre and the zoom. Moves: to(view, t0, dur) eases each given
   key from where the camera is at t0 (zooms keep one world point still, as the engine's camera does); cut(view, t0).
   Layers slide by their parallax factor k against the base view. soft(t0, on) swaps the far layers (k < 1) for their
   blurred copies: shallow focus on close shots (on = 'all' blurs the puppets' plane too, for a set seen behind a close-up).
   Puppets go in cam.stage, a k = 1 plane drawn just after the layer named `after`. Without one it is the set's layer
   marked stage: true in sets.js (bake_sets.py and painted.py keep the mark), else the first layer with k 1, so a set
   that always needs the same place for its puppets says so once (a river's tree in front of the bank, a house whose
   front hides whoever is inside). stages: [layer names] adds a plane after each of those layers too, cam.stageAt[name],
   for things that stand further back: ducks on a pond in front of its water, a grandmother at the window of a house
   layer drawn over cam.stage. cam.onPlane(name, sx, sy) is where to put a thing on the plane of layer `name` so that
   it shows at screen point (sx, sy) of the frame (SW × SH: 1600 × 900, or 900 × 1600 upright) the last apply() drew: the sun or a far bird on
   stages: ['clouds'], kept at one spot of the sky while the camera pans (pose it after cam.apply each frame). */
function paperCam(p, setName, v0 = {}, { after = null, stages = [] } = {}) {
  const root = mk('g', {}, p), view = mk('g', {}, root), world = mk('g', {}, view), layers = [], ops = [], softs = [], shakes = [];
  if (typeof SETS === 'undefined') throw new Error(`paperCam('${setName}'): no SETS: load ../img/sets/sets.js before paper.js (bake_sets.py writes it; lift.py for a scanned book)`);
  let stage = null; const stageAt = {}, set = SETS[setName];
  if (!set) throw new Error(`paperCam: no set '${setName}' in img/sets/sets.js (${Object.keys(SETS).join(', ')})`);
  after ??= (set.find(L => L.stage) || set.find(L => L.k === 1) || set[set.length - 1]).name;
  for (const n of [after, ...stages]) if (!set.some(L => L.name === n)) console.warn(`paperCam: set '${setName}' has no layer '${n}' (${set.map(L => L.name).join(', ')})`);
  // A set whose first layer names its paper colour (lift.py's sets: a book's page, narrower than the frame) lies on an
  // endless sheet of it, so a pan, a zoom out or a shake never sees past the picture.
  if (set[0]?.paper) mk('rect', { x: -6000, y: -6000, width: 13600, height: 12900, fill: set[0].paper }, world);
  for (const L of set) {
    const g = mk('g', {}, world), [x, y, width, height] = L.box, img = { x, y, width, height, preserveAspectRatio: 'none' };
    const sharp = mk('image', { href: `../img/sets/${setName}/${L.name}.webp`, ...img }, g);
    const blur = L.soft ? mk('image', { href: `../img/sets/${setName}/${L.name}-soft.webp`, ...img, visibility: 'hidden' }, g) : null;
    layers.push({ g, k: L.k, sharp, blur, name: L.name });
    if (stages.includes(L.name)) layers.push({ g: stageAt[L.name] = mk('g', {}, world), k: L.k });
    if (L.name === after) layers.push({ g: stage = mk('g', {}, world), k: 1 });
  }
  if (!stage) layers.push({ g: stage = mk('g', {}, world), k: 1 });   // an unknown `after` (warned above): in front of everything
  mk('rect', { width: SW, height: SH, fill: 'url(#vignette)', 'pointer-events': 'none' }, root);   // a tap goes through to the picture
  // Parallax is measured from the set's own framing (base), wherever the beat's first view is.
  const base = { x: SW / 2, y: SH / 2, z: 1 }, start = { ...base, ...v0 };   // the frame's centre, either way up
  let shown = start;   // the view the last apply() drew
  let drawn = null;   // the last apply()'s time and pan, so a layer moved after it is placed for the same frame
  const place = L => { const { q, dx, dy } = drawn;
    tf(L.g, `translate(${((1 - L.k) * dx).toFixed(1)} ${((1 - L.k) * dy).toFixed(1)})${L.fx ? ' ' + L.fx(Math.floor(q * FPS / 2) * 2 / FPS) : ''}`); };
  function at(t, n = ops.length) {
    const s = { ...start };
    for (let i = 0; i < n && ops[i].t0 <= t; i++) {
      const o = ops[i], a = o.from || (o.from = at(o.t0, i)), q = o.dur ? ease(Math.min(1, (t - o.t0) / o.dur)) : 1;
      const v = {}; for (const k in o.v) v[k] = typeof o.v[k] === 'function' ? o.v[k](t) : o.v[k];   // a key may follow
      if ('z' in v) s.z = a.z * (v.z / a.z) ** q;
      const u = 'z' in v && Math.abs(v.z - a.z) > 1e-6 ? (1 / s.z - 1 / a.z) / (1 / v.z - 1 / a.z) : q;
      for (const k of ['x', 'y']) if (k in v) s[k] = a[k] + (v[k] - a[k]) * u;
    }
    return s;
  }
  const cam = { root, world, stage, stageAt, at,
    to(v, t0, dur = 1) { ops.push({ v, t0, dur }); ops.sort((a, b) => a.t0 - b.t0); ops.forEach(o => delete o.from); return cam; },
    cut: (v, t0) => cam.to(v, t0, 0),
    show(name, on) { for (const L of layers) if (L.name === name) vis(L.g, on); return cam; },   // swap a set layer (weather)
    layer: name => layers.find(L => L.name === name)?.g,   // a set layer's group, to move, clip or fade one layer (a pond draining)
    // move(name, q => transform) adds a transform to a set layer each frame, after its parallax: grass swaying from its
    // foot (q => `translate(0 860) skewX(${1.5 * Math.sin(q * 1.9)}) translate(0 -860)`), clouds drifting (q => `translate(${q * 6} 0)`).
    // Set before or after apply() in a frame, it draws that frame: a layer moved after apply() is placed again at once
    // (a rebuilt beat's first frame is drawn the moment stopClock is called).
    move(name, fn) { const L = layers.filter(L => L.name === name); if (!L.length) console.warn(`paperCam.move: set '${setName}' has no layer '${name}'`); L.forEach(L => { L.fx = fn; if (drawn) place(L); }); return cam; },
    onPlane(name, sx, sy) {
      const L = layers.find(L => L.name === name), s = shown;
      if (!L) { console.warn(`paperCam.onPlane: set '${setName}' has no layer '${name}'`); return { x: sx, y: sy }; }
      return { x: (sx - SW / 2) / s.z + s.x - (1 - L.k) * (s.x - base.x), y: (sy - SH / 2) / s.z + s.y - (1 - L.k) * (s.y - base.y) };
    },
    soft(t0, on) { softs.push([t0, on]); softs.sort((a, b) => a[0] - b[0]); return cam; },
    shake(t0, dur, amp = 10) { shakes.push([t0, dur, amp]); return cam; },
    apply(q, f, camQ = q) {   // camQ: the time the camera itself is posed at (still.py --hold-cam holds it; layers' move() keep q)
      const s = shown = at(camQ);
      let sx = 0, sy = 0;
      for (const [t0, d, amp] of shakes) if (camQ >= t0 && camQ < t0 + d) { sx += jit(f, 91) * amp; sy += jit(f, 92) * amp; }
      tf(view, `translate(${SW / 2 + sx} ${SH / 2 + sy}) scale(${s.z}) translate(${-s.x} ${-s.y})`);   // tf skips an unchanged value (a repaint in Firefox)
      drawn = { q, dx: s.x - base.x, dy: s.y - base.y };
      let soft = false; for (const [t0, on] of softs) if (camQ >= t0) soft = on;
      for (const L of layers) {
        place(L);
        if (L.blur) { const b = soft === 'all' || (soft && L.k < 1); vis(L.blur, b); vis(L.sharp, !b); }   // never 'visible': it would show through a hidden camera
      }
      FLICKER.style.opacity = (.02 + .02 * jit(f, 30)).toFixed(3);   // the exposure flicker of real frames
    },
  };
  return cam;
}

/* ---------- coverage: wides for what happens, singles for who speaks ----------
   coverage(cam, shots, { cast, wideOnly, overlays, D }) cuts cam at each shot and returns shot(q): the shot on screen
   at q, with on(name), whether that puppet shows in it. A shot is { t, kind, who, view }: 'wide' (the whole stage,
   the set sharp; view defaults to the set's own framing), 'single' or 'close' (the speaker `who` alone, the set behind
   gone soft; view frames it), or the name of an overlay in `overlays` (an insert or a screen filling the frame, shown
   only during its shot). In a single only its speaker shows: every other puppet in `cast` ({ name: puppet }) is hidden,
   and so is every piece in `wideOnly` (props on the puppets' plane, a laptop, a cable, which would stay sharp in front of
   the soft set). Hidden puppets need no pose: pose only those shot(q).on(name) says show, which Firefox thanks you
   for. A shot at or past D (the beat's end on its clock, pre included) never shows, and a single of someone not in
   the cast or an unknown overlay frames nothing: each is named in a console warning, which check.py prints.
     const shot = coverage(cam, [{ t: 0, kind: 'wide' }, { t: m('s02.ask'), kind: 'single', who: 'kid', view: { x: 640, y: 560, z: 2.2 } },
       { t: m('s02.look'), kind: 'note' }], { cast: { kid, cat }, wideOnly: [table], overlays: { note: noteInsert.g }, D });
     stopClock(D, (q, f) => { const s = shot(q); if (s.on('kid')) kid.pose({ ... }, f); if (s.on('cat')) cat.pose({ ... }, f); cam.apply(q, f); }); */
function coverage(cam, shots, { cast = {}, wideOnly = [], overlays = {}, D = Infinity } = {}) {
  shots = [...shots].sort((a, b) => a.t - b.t);
  const framed = k => k === 'single' || k === 'close';
  for (const s of shots) {
    if (s.t >= D) console.warn(`coverage: the ${s.kind} shot at ${s.t.toFixed(2)} s is at or past the beat's end (D ${D.toFixed(2)}, pre included): it never shows`);
    if (framed(s.kind) && !cast[s.who]) console.warn(`coverage: a ${s.kind} of '${s.who}', who is not in the cast (${Object.keys(cast).join(', ') || 'none given'})`);
    if (s.kind !== 'wide' && !framed(s.kind) && !overlays[s.kind]) console.warn(`coverage: no overlay '${s.kind}' (${Object.keys(overlays).join(', ') || 'none given'})`);
    if (s.kind === 'wide' || s.view) { cam.cut(s.view || { x: SW / 2, y: SH / 2, z: 1 }, s.t); cam.soft(s.t, s.kind === 'wide' ? false : 'all'); }
  }
  let last = null;
  return q => {
    let cur = shots[0]; for (const s of shots) if (q >= s.t) cur = s;
    const wide = cur.kind === 'wide', over = !wide && !framed(cur.kind);
    if (cur !== last) {   // visibility written only at a cut
      last = cur;
      for (const [k, g] of Object.entries(overlays)) vis(g, k === cur.kind);
      for (const [n, p] of Object.entries(cast)) vis(p.g, wide || !over && cur.who === n);
      for (const e of wideOnly) vis(e, wide);
    }
    return { ...cur, on: n => wide || !over && cur.who === n };
  };
}

/* ---------- small live pieces ---------- */
// Chimney smoke: paper puffs that rise, drift and fade, one cycle every `every` seconds.
function smoke(parent, x, y, n = 4, every = 3.2) {
  const puffs = Array.from({ length: n }, () => { const g = mk('g', {}, parent); g.innerHTML = '<g filter="url(#paper)"><circle r="20" fill="#f4ecdc"/></g>'; return g; });
  bakeAll(parent);
  return q => puffs.forEach((g, i) => {
    const u = ((q / every + i / n) % 1 + 1) % 1;
    tf(g, `translate(${(x + 60 * u + 12 * Math.sin(u * 6)).toFixed(1)},${(y - 190 * u).toFixed(1)}) scale(${((14 + 30 * u) / 20).toFixed(3)})`);
    g.setAttribute('opacity', (Math.min(1, u * 5) * (1 - u) * .95).toFixed(2));
  });
}

// The mouth shape a clip's cues give `t` seconds into it ('X' rest before and after).
// A clip mouths.py has not run on has no shapes: the puppet would keep its mouth shut, so the console says so once
const NO_MOUTHS = new Set();
const mouthAt = (clip, t) => {
  const cues = typeof MOUTHS !== 'undefined' && MOUTHS[clip];
  if (!cues && !NO_MOUTHS.has(clip)) { NO_MOUTHS.add(clip); console.error(`mouthAt: no mouth shapes for '${clip}' in MOUTHS (lib/mouths.js): run mouths.py on its clip, or check the name`); }
  let m = 'X'; if (t < 0) return m; for (const [at, k] of cues || []) { if (at > t) break; m = k; } return m; };

/* ---------- puppets ----------
   A puppet is paper pieces on brass pins, built at its hip (0, 0) facing right, feet near y 166. pose(o, f) sets the
   whole state for frame f; any key left out keeps its rest value. A profile puppet that turns round squashes its
   side figure, shows its whole front figure through the thin middle of the turn and comes out mirrored (puppets.md). */
const tack = (x, y) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#caa24c" stroke="#7d5f22" stroke-width="1.2"/>`;   // a brass pin: the title card hangs on one
const pinAt = (x, y) => window.PUPPET_PINS ? tack(x, y) : '';   // the joints' pins show only where a book sets window.PUPPET_PINS = true
const tf = (el, s) => { if (el._t !== s) el.setAttribute('transform', el._t = s); };
const vis = (el, on) => { const v = on ? 'inherit' : 'hidden'; if (el._v !== v) el.setAttribute('visibility', el._v = v); };

function pieces(g) { const o = {}; g.querySelectorAll('[data-p]').forEach(e => o[e.dataset.p] = e); return o; }
function face(h, o) {   // eyes and mouth of one head
  h.querySelectorAll('.eyeO').forEach(e => vis(e, !o.shut)); h.querySelectorAll('.eyeC').forEach(e => vis(e, !!o.shut));
  h.querySelectorAll('.mouth').forEach(e => { const m = '#m' + (o.mouth || 'X'); if (e._m !== m) e.setAttribute('href', e._m = m); });
}
// Blinks: closed for two frames at each listed time.
const blinking = (q, times) => times.some(b => q >= b && q < b + 2 / FPS);

/* ---------- baking puppet pieces ----------
   Running the paper filter live on every piece costs too much once a close-up enlarges them, so every filtered
   piece is drawn once to a bitmap (at RES px per unit) and replaced by that image. Parts that change (eyes, mouths,
   brows, pieces with data-p) stay live; a filtered live part is baked on its own. Identical pieces share one bitmap. */
// a piece over 1024 units (a whole backdrop baked as one) gets fewer px per unit: 4096 px a side is as much as a canvas
// is safely given, and more than the frame shows
const bakeRes = (w, h) => Math.min(RES, 4096 / Math.max(w, h));
const RES = 4, bakedReady = new Map(), bakedJobs = new Map(), PAPER_EXTRA = [];   // extra defs (patterns) other files add
// Pieces baked ahead of time (SKILL/scripts/bake_puppets.py): img/puppets/<hash>.webp, listed in
// window.BAKED. A piece missing from it (just edited) is baked here in the browser; ?bake ignores the list.
const BAKED = new URLSearchParams(location.search).has('bake') ? {} : (window.BAKED || {});
const keyHash = k => { let h = 2166136261; for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619); return (h >>> 0).toString(16).padStart(8, '0'); };
const isLive = e => e.hasAttribute('data-p') || ['eyeO', 'eyeC', 'mouth'].some(c => e.classList.contains(c));
function rasterize(svg, w, h) {
  return new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); URL.revokeObjectURL(img.src); c.toBlob(b => ok(URL.createObjectURL(b))); };
    img.onerror = no;
    img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  });
}
function bakeAll(root) {
  // Measure everything first, then change the DOM: a getBBox after each change would lay the page out again every time.
  const covered = el => { for (let c = el, a = el.parentNode; a && a !== root; c = a, a = a.parentNode) if (isLive(c)) return false; else if (a.hasAttribute?.('filter')) return true; return false; };
  const items = [];
  for (const el of root.querySelectorAll('[filter]')) {
    if (covered(el)) continue;   // drawn into a filtered ancestor's bitmap
    const bb = el.getBBox(), x = Math.floor(bb.x - 10), y = Math.floor(bb.y - 10), w = Math.ceil(bb.width + 22), h = Math.ceil(bb.height + 24);
    const clone = el.cloneNode(true);
    ['transform', 'visibility', 'data-p', 'opacity'].forEach(a => clone.removeAttribute(a));
    [...clone.children].forEach((c, i) => { if (isLive(el.children[i])) c.remove(); });
    items.push({ el, x, y, w, h, html: clone.outerHTML });
  }
  const jobs = [];
  for (const { el, x, y, w, h, html } of items) {
    const key = `${x} ${y} ${w} ${h}|${html}`;
    const apply = url => {
      if (!el.hasAttribute('filter')) return;
      el.removeAttribute('filter');
      [...el.children].forEach(c => { if (!isLive(c)) c.remove(); });
      el.insertBefore(mk('image', { href: url, x, y, width: w, height: h }), el.firstChild);
    };
    const file = BAKED[keyHash(key)];
    if (file) { apply(`../img/puppets/${file}`); continue; }
    if (bakedReady.has(key)) { apply(bakedReady.get(key)); continue; }
    if (!bakedJobs.has(key)) bakedJobs.set(key, rasterize(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w * bakeRes(w, h)}" height="${h * bakeRes(w, h)}" viewBox="${x} ${y} ${w} ${h}">${PAPER_DEFS}<defs>${PAPER_EXTRA.join('')}</defs>${html}</svg>`, w * bakeRes(w, h), h * bakeRes(w, h))
      .then(url => (bakedReady.set(key, url), url)));
    jobs.push(bakedJobs.get(key).then(apply));
  }
  return Promise.all(jobs);
}
// Build the book's pieces once at load, off screen, so their bitmaps are ready before the first beat needs them.
function paperWarm(build) {
  const svg = mk('svg', { width: 1, height: 1, style: 'position:absolute;left:-10px;top:-10px' });
  document.body.appendChild(svg);
  build(mk('g', {}, svg));
  return bakeAll(svg).then(() => svg.remove());
}

/* ---------- walking ----------
   A compass walk: the stance foot stays planted while the hip rides over it, so feet never slide. tau seconds into
   the walk, `period` s per two steps; returns leg angles and knee bends (degrees), how far the hip has travelled (d)
   and how far it has dropped from standing (drop), both in the puppet's own units. */
function walk(tau, { L = 166, A = 22, period = 1, knee = 38 } = {}) {
  tau = Math.max(0, tau);
  const a = A * Math.PI / 180, ph = 2 * Math.PI * tau / period, j = Math.floor((ph + Math.PI / 2) / Math.PI);
  const ts = (j % 2 ? 1 : -1) * a * Math.sin(ph), near = a * Math.sin(ph) * 180 / Math.PI;
  const swing = knee * Math.max(0, Math.cos(ph - j * Math.PI)), nearStance = j % 2 === 1;
  return { ph, d: j * 2 * L * Math.sin(a) - L * Math.sin(ts), drop: L * (1 - Math.cos(ts)),
           near, far: -near, kNear: nearStance ? 0 : swing, kFar: nearStance ? swing : 0 };
}

// A piece of the set that sits in front of puppets (a trunk, a bush, a blanket): drawn like a puppet piece, baked.
function prop(parent, svg, attrs = {}) { const g = mk('g', attrs, parent); g.innerHTML = svg; bakeAll(g); return g; }

// The iris closing on (cx, cy) between t0 and t0 + dur, as in old films; then black.
function iris(p, t0, dur, cx, cy) {
  const e = mk('path', { fill: '#120a05', 'fill-rule': 'evenodd' }, p);
  return q => {
    const u = (q - t0) / dur; vis(e, u > 0);
    if (u <= 0) return;
    const r = Math.max(0, Math.hypot(SW, SH) * (1 - ease(Math.min(1, u))));
    e.setAttribute('d', `M-50,-50 H${SW + 50} V${SH + 50} H-50 Z M${cx - r},${cy} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0 Z`);
  };
}
// A scene change: a tree trunk (or any dark foreground, redraw it) passing close in front of the camera, right to left: 'in' ends with the frame covered (a scene
// ends), 'out' starts covered and uncovers it (the next scene begins).
function trunkWipe(p, t0, dur, mode = 'in') {
  const g = mk('g', {}, p);
  g.innerHTML = `<g filter="url(#paper)"><path d="M0,-40 C40,200 -30,600 20,940 L2100,940 L2100,-40 Z" fill="#5a3b24"/>
    ${[160, 420, 700, 980, 1300, 1600].map((x, i) => `<path d="M${x},-40 C${x + 30},${200 + i * 40} ${x - 40},${560 - i * 30} ${x + 10},940" stroke="#46301d" stroke-width="${10 + (i % 3) * 5}" fill="none"/>`).join('')}</g>`;
  bakeAll(g);
  const k = SH / 900, [a, b] = mode === 'in' ? [SW + 50, -200] : [-200, -(2100 * k + 50)];   // drawn for 900 tall: scaled to the frame
  return q => { const u = Math.min(1, Math.max(0, (q - t0) / dur)); vis(g, mode === 'in' ? u > 0 : u < 1); tf(g, `translate(${(a + (b - a) * ease(u)).toFixed(0)},0) scale(${k})`); };
}
// A page turn between places: the next page comes over this one like a turned leaf, a sheet of `paper` with a soft
// shadow at its edge sweeping right to left. 'in' ends with the frame covered (the scene ends on it), 'out' starts
// covered and uncovers the next scene (put an 'out' at 0 in the scene after an 'in'). A leaf turns quickly: turns of up
// to 1.5 s showed Millions of Cats' first viewers a blank sheet, and .45 s read as a page. Put it last in the scene's
// panel, so it draws on top. The colours are Millions of Cats' cream pages; give a book's own paper.
let pageTurns = 0;
function pageTurn(p, t0, dur = .45, mode = 'in', { paper = '#efe8d6', edge = '#e6dcc4', shade = '#2a1608' } = {}) {
  if (mode !== 'in' && mode !== 'out') console.error(`pageTurn: mode '${mode}' is not 'in' or 'out'; turning 'in'`);
  const g = mk('g', {}, p), n = ++pageTurns, H = SH + 120;
  g.innerHTML = `<defs><linearGradient id="turnEdge${n}" x1="0" x2="1"><stop offset="0" stop-color="${shade}" stop-opacity="0"/><stop offset="1" stop-color="${shade}" stop-opacity=".28"/></linearGradient>
    <linearGradient id="turnFace${n}" x1="0" x2="1"><stop offset="0" stop-color="${edge}"/><stop offset=".12" stop-color="${paper}"/><stop offset="1" stop-color="${paper}"/></linearGradient></defs>
    <rect x="-90" y="-60" width="90" height="${H}" fill="url(#turnEdge${n})"/><rect x="0" y="-60" width="${SW + 400}" height="${H}" fill="url(#turnFace${n})"/>`;
  const [a, b] = mode === 'out' ? [-60, -(SW + 600)] : [SW + 100, -60];
  return q => { const u = Math.min(1, Math.max(0, (q - t0) / dur)); vis(g, mode === 'out' ? u < 1 : u > 0);
    tf(g, `translate(${(a + (b - a) * (1 - (1 - u) ** 2)).toFixed(0)},0)`); };
}
// A thought: a little cloud of paper with an ink rim rising from (x, y) (a head) in three dots to a bubble at (bx, by),
// holding whatever the scene puts in its `inside` group (drawn about the bubble's centre, not clipped: the cloud's
// middle is an ellipse r·.8 by r·.58; several things to swap, a word turning into a picture, are children the scene
// shows and hides). pose(q, t0, t1, at) grows it in over 0.4 s on the paper kit's steps from t0, gone at t1; `at`
// ({ x, y, bx, by }, any of them) moves the head and the bubble this frame, for a thinker who walks or a camera that
// follows (the dots always run between the two). Joke Collection, Millions of Cats and The Little Horse each drew their
// own; this is Millions of Cats' (`paper` and `ink` give a book's own colours: Joke Collection's white bubbles are
// paper '#fbfbf6', ink '#1d1a1a').
function thinkCloud(parent, x, y, bx, by, { r = 120, paper = '#efe8d6', ink = '#1e1a16' } = {}) {
  const g = mk('g', {}, parent), bub = mk('g', {}, g), inside = mk('g', {}, bub);
  const lump = Array.from({ length: 9 }, (_, i) => { const a = i / 9 * Math.PI * 2; return `<circle cx="${(Math.cos(a) * r * .78).toFixed(1)}" cy="${(Math.sin(a) * r * .55).toFixed(1)}" r="${(r * .42).toFixed(1)}"/>`; }).join('');
  bub.insertAdjacentHTML('afterbegin', `<g filter="url(#paper)"><g fill="${ink}">${lump}</g></g><g fill="${paper}" transform="scale(.95)">${lump}<ellipse rx="${r * .8}" ry="${r * .58}"/></g>`);
  const dots = [.25, .5, .75].map((k, i) => mk('circle', { r: 8 + i * 6, fill: paper, stroke: ink, 'stroke-width': 3 }, g));
  bakeAll(bub);
  return { g, inside, pose(q, t0, t1 = Infinity, at = {}) {
    const on = q >= t0 && q < t1; vis(g, on); if (!on) return;
    const X = at.x ?? x, Y = at.y ?? y, BX = at.bx ?? bx, BY = at.by ?? by;
    const u = span(q, t0, t0 + .4); dots.forEach((d, i) => { const k = (i + 1) / 4; d.setAttribute('cx', X + (BX - X) * k); d.setAttribute('cy', Y + (BY - Y) * k); vis(d, u > i / 4); });
    tf(bub, `translate(${BX} ${BY + Math.sin(q * 2) * 3}) scale(${Math.max(.01, Math.floor(u * 4) / 4)})`);
  } };
}
// The title card at the end: a paper label that drops in on its pin, as wide as its words. The words default to the
// player's "The End" in the page's language (<html lang>); give your own in the book's language. { x, y } is the card's
// centre (default the frame's centre), size the letters' height in px (a title too long for the frame gets smaller
// letters). Arabic words are set upright in a Naskh book face, and Chinese, Japanese and Korean words upright too (those
// scripts have no italic). Put it where it covers nothing the last shot needs (a score, a face).
function endCard(p, t0, words = translate('theEnd'), { x = SW / 2, y = SH / 2, size = 78 } = {}) {
  const rtl = isRTL(words), face = rtl ? '"Noto Naskh Arabic", "Traditional Arabic", Georgia, serif' : 'Georgia, serif';
  const slant = rtl || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(words) ? '' : 'italic';
  const c = document.createElement('canvas').getContext('2d'), wide = s => (c.font = `${slant} ${s}px ${face}`, c.measureText(words).width + 2.2 * s);
  if (wide(size) > SW - 100) size = Math.floor(size * (SW - 100) / wide(size));
  const w = Math.max(480, Math.ceil(wide(size))), h = Math.round(size * 3.08), L = Math.round(x - w / 2), T = Math.round(y - h / 2);
  const text = String(rtlText(words)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const g = prop(p, `<g filter="url(#paper)"><rect x="${L}" y="${T}" width="${w}" height="${h}" rx="14" fill="#f3e9d2"/><rect x="${L + 20}" y="${T + 20}" width="${w - 40}" height="${h - 40}" rx="8" fill="none" stroke="#c8322f" stroke-width="5"/></g>
    <text x="${x}" y="${Math.round(y + size * .36)}" text-anchor="middle" font-family='${face}' font-size="${size}"${slant ? ` font-style="${slant}"` : ''} fill="#5a2a1e">${text}</text>${tack(x, T + 12)}`);
  return q => { const u = (q - t0) * FPS; vis(g, u >= 0); const d = [-60, -20, 8, -3, 0][Math.min(4, Math.max(0, Math.floor(u / 2)))]; tf(g, `translate(0,${d})`); };
}
