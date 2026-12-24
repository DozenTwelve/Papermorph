/* jack.js — what the scenes of The House That Jack Built share: the cat, the garden's cast, and small motions.
   Coordinates named "page" are px of the scanned page, as in the lift manifest. */
'use strict';
const JACK_PAPER = { paper: '#faf3e0', edge: '#efe5cb', shade: '#3a2414' };   // pageTurn in this book's paper
const peak = (q, t, w = .2) => Math.max(0, 1 - Math.abs(q - t) / w);          // a small bump in time
const twos = q => Math.floor(q * FPS / 2) * 2 / FPS;
const flick = (q, ...ts) => { let v = 0; for (const t of ts) if (q >= t && q < t + .5) v += Math.sin((q - t) / .5 * Math.PI * 3) * (1 - (q - t) / .5); return v; };   // an ear flick: two quick beats dying away

// An eyelid over a drawn eye, in the part it belongs to: page centre, half-width, half-height, the fur's colour.
function eyelid(puppet, name, part, [px, py], rx, ry, fill, tilt = 0) {
  const C = CUT[name], x = (px - C.pa[0]) * C.sc, y = (py - C.pa[1]) * C.sc, g = mk('g', { transform: `translate(${x} ${y}) rotate(${tilt})` }, puppet.part[part]);
  mk('ellipse', { rx: rx * C.sc, ry: ry * C.sc, fill }, g);
  mk('path', { d: `M${-rx * C.sc},${ry * .25 * C.sc} Q0,${ry * C.sc} ${rx * C.sc},${ry * .1 * C.sc}`, fill: 'none', stroke: '#7a4a34', 'stroke-width': 4 * C.sc, 'stroke-linecap': 'round' }, g);
  return on => vis(g, on);
}
// Ears are cut as parts of the figure; hung inside the head they turn with it and still flick on their own pins.
function ears(puppet) { for (const e of ['earL', 'earR']) puppet.part.head.appendChild(puppet.part[e]); }

// The cat of the first plate. act(q, f, { wiggle, lash, nose, flat, shut }): hindquarters wriggle, tail lashes, nose lifts
// (degrees), ears lie flat 0…1.
function jackCat(parent) {
  const at = pagePos('kitchen', 'cat'), cat = cutPuppet(parent, 'cat'); ears(cat);
  const lidR = eyelid(cat, 'cat', 'head', [661, 1561], 42, 27, '#fbf3e2', 6), lidL = eyelid(cat, 'cat', 'head', [545, 1541], 19, 27, '#f2dcae', 0);
  return { ...cat, at, act(q, f, { wiggle = 0, lash = 0, nose = 0, flat = 0, pounce = 0, shut = false, flicks = [] } = {}) {
    const t = twos(q), w = Math.sin(t * 19) * wiggle, fl = flick(q, ...flicks);
    lidR(shut); lidL(shut);
    cat.pose({ x: at.x + 5 * w - 44 * pounce, y: at.y, sk: .5 * Math.sin(t * 1.1) + 1.8 * w - 8 * pounce, sq: 1 + .008 * Math.sin(t * 2.2) - .03 * wiggle + .05 * pounce, parts: {
      tail: 5 * Math.sin(t * 1.9) + lash * 11 * Math.sin(t * 7.5), head: nose + 1.1 * Math.sin(t * 1.3 + 1),
      earL: -12 * fl - 20 * flat, earR: 10 * fl + 24 * flat } }, f);
  } };
}

// The second plate's cast, each where Caldecott drew it. The geese stand on the yard's plane, behind the wall.
const YARD_K = SETS.garden.find(L => L.name === 'yard').k;
function jackGarden(p, view) {
  const cam = paperCam(p, 'garden', view, { stages: ['yard'] }), yard = cam.stageAt.yard, put = {}, at = {};
  for (const n of ['gooseA', 'gooseD', 'gooseB', 'gooseC']) { put[n] = cutPuppet(yard, n); at[n] = pagePos('garden', n); }
  for (const n of ['leafM', 'leafT', 'leafR', 'rose2', 'leaf1', 'rose1', 'dog']) { put[n] = cutPuppet(cam.stage, n); at[n] = pagePos('garden', n); }
  ears(put.dog);
  // The print leaves his eye a bare white glint, blank in a close-up: brown it and give it a pupil. No blink: a lid here reads as a hole.
  const D = CUT.dog, eye = mk('g', { transform: `translate(${(879 - D.pa[0]) * D.sc} ${(1089 - D.pa[1]) * D.sc}) rotate(38) scale(${D.sc})` }, put.dog.part.head);
  mk('ellipse', { rx: 14, ry: 8.5, fill: '#b9793f' }, eye); mk('circle', { cx: 1, r: 6.5, fill: '#2e1610' }, eye); mk('circle', { cx: 1, cy: -3.5, r: 2, fill: '#fbf3e2' }, eye);
  // necks: { gooseB: degrees, … }; hideA: 0 out … 1 gone behind the wall; bill: 0 … 1 open; duck 0 … 1 all of them;
  // dog: { head, ear, puff, flicks }; wind 0 … 2
  const act = (q, f, { necks = {}, bob = {}, hideA = 0, bill = 0, duck = 0, dog = {}, wind = 1 } = {}) => {
    const t = twos(q);
    for (const [i, n] of ['gooseB', 'gooseC', 'gooseD'].entries()) {
      const idle = 3 * Math.sin(t * (1.2 + .17 * i) + i * 2) + 5 * Math.max(0, Math.sin(t * .8 + i * 2.1)) ** 6;
      const s = n === 'gooseD' ? 1 : -1;
      put[n].pose({ x: at[n].x, y: at[n].y, sq: 1 + .009 * Math.sin(t * 2 + i) - (n === 'gooseD' ? .09 : .035) * duck, rot: .5 * Math.sin(t * .9 + i),
        parts: { neck: (necks[n] ?? 0) + idle * (1 - duck) + s * 4 * duck }, move: { neck: [0, -(bob[n] ?? 0) + { gooseB: 36, gooseC: 42, gooseD: 10 }[n] * duck] } }, f);
    }
    // she is cut off at the wall's edge, so she keeps to the wall's plane although she stands behind it
    const v = cam.at(q), dx = (1 - YARD_K) * (v.x - 800), dy = (1 - YARD_K) * (v.y - 450);
    put.gooseA.pose({ x: at.gooseA.x - dx - 240 * hideA, y: at.gooseA.y - dy + 14 * hideA, rot: (necks.gooseA ?? 0) + 2.5 * Math.sin(t * 1.7), parts: { bill: -8 + 30 * bill } }, f);
    const g = k => wind * (2.6 * Math.sin(t * 1.6 + k) + 1.2 * Math.sin(t * 3.7 + 2 * k));
    for (const [n, k, a] of [['rose1', 0, .9], ['leaf1', .6, 2], ['rose2', 1.1, 1], ['leafT', 1.6, 1.5], ['leafR', 2.2, 1.7], ['leafM', 2.9, 1.3]])
      put[n].pose({ x: at[n].x, y: at[n].y, rot: a * g(k) }, f);
    const fl = flick(q, ...(dog.flicks || []));
    put.dog.pose({ x: at.dog.x, y: at.dog.y, sq: 1 + .007 * Math.sin(t * 1.7) + (dog.puff ?? 0) * .015, move: { head: [1.6 * (dog.head ?? 0), 0] }, parts: { head: (dog.head ?? 0) + 1.1 * Math.sin(t * .8),
      earL: 16 * fl + (dog.ear ?? 0), earR: -14 * fl - (dog.ear ?? 0) } }, f);
    // the grass by the wall's foot is painted into the set; the clouds of leaves over the fence stir
    cam.apply(q, f);
  };
  return { cam, put, at, act };
}
