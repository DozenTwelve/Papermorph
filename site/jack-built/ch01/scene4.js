/* scene4.js — the dog has had enough of being talked about. Close on him; the geese; the whole plate and the end card. */
'use strict';
const PRE4 = 2.3;
sfx('scene4', 0, 'birds', .4, { loop: true });

function scene4(p, D) {
  const TU = clipAt('scene4', PRE4, 'uhoh'), T2 = TU - .35, T3 = clipAt('scene4', PRE4, 'hush4', -.45);
  const { cam, act } = jackGarden(p, { x: 590, y: 300, z: 1.95 });   // closer than scene 2 left him: the video cuts straight from there
  cam.to({ x: 600, y: 295, z: 2.15 }, 0, T2).cut({ x: 1215, y: 265, z: 1.85 }, T2)
    .cut({ x: 1210, y: 450, z: .47 }, T3);
  const card = endCard(p, T3 + .7, 'The End', { x: 1235, y: 450, size: 70 });
  sfx('scene4', .7, 'hmph', .55); sfx('scene4', TU + .75, 'whoosh', .3); sfx('scene4', T3 + .75, 'tock', .3);

  stopClock(D, (q, f) => {
    const turn = span(q, .6, 1.0), duck = span(q, TU + .75, TU + .95) * (1 - .75 * span(q, T3 + 1.6, T3 + 2.4)), a = between(q, TU, TU + .75);
    act(q, f, { duck, hideA: span(q, TU + .8, TU + 1) - span(q, T3 + 1.4, T3 + 1.9) * .9, bill: a ? OPEN4(q - TU) : .05, necks: { gooseA: a ? -8 : 0, gooseB: -5 * span(q, T2, TU), gooseC: -8 * span(q, T2, TU), gooseD: -8 * span(q, T2, TU) },
      dog: { head: 4 * turn - 2 * flick(q, .7), ear: 5 * turn, puff: turn * Math.max(0, Math.sin(q * 5)), shut: blinking(q, [.35, 1.6, T3 + 1]), flicks: [.2, T3 + 1.7] } });
    card(q);
  });
}
const OPEN4 = t => ({ X: 0, A: .1, B: .4, C: .65, D: 1, E: .8, F: .5 })[mouthAt('uhoh', t)] ?? .4;
