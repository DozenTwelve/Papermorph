/* scene2.js — the second plate (p16) and, for "That worried the Cat,", the line drawing of it (p18). Down the wall from
   the roses to the dog; the drawing; then the geese hand the rest of the rhyme on, a line each. */
'use strict';
const PRE2 = 3.3;
sfx('scene2', 0, 'birds', .4, { loop: true });

function scene2(p, D, m) {
  const T2 = m('dog.worried') - .3, T3 = m('dog.rat') - .3, T4 = m('dog.malt'), T5 = m('dog.house') - .25, TH = clipAt('scene2', PRE2, 'hush2', .1);
  const garden = jackGarden(p, { x: 640, y: -330, z: 1.55 }), { cam } = garden;
  cam.to({ x: 650, y: 330, z: 1.35 }, 1.0, 2.7).to({ x: 655, y: 325, z: 1.45 }, 3.7, 2)
    .cut({ x: 1205, y: 255, z: 1.85 }, T3).to({ x: 1235, y: 265, z: 2.05 }, T3, T5 - T3)
    .to({ x: 800, y: 450, z: .47 }, T5, 2.4)
    .cut({ x: 890, y: 290, z: 1.6 }, TH - .35);   // the first goose has come up behind his ear
  const line = paperCam(p, 'line', { x: 800, y: 450, z: 1.02 });
  line.to({ x: 740, y: 460, z: 1.2 }, T2, T3 - T2);
  const dog = cutPuppet(line.stage, 'dog18'), cat = cutPuppet(line.stage, 'cat18'), dAt = pagePos('line', 'dog18'), cAt = pagePos('line', 'cat18');
  line.move('flowers', q => `translate(980 280) skewX(${(3 * Math.sin(q * 2.4)).toFixed(2)}) translate(-980 -280)`);
  const turn = pageTurn(p, 0, .45, 'out', JACK_PAPER);
  sfx('scene2', T2 + .15, 'bark', .6); sfx('scene2', T2 + .8, 'hiss', .45); sfx('scene2', T2 + 1.7, 'bark', .5); sfx('scene2', TH, 'honk-small', .4);

  stopClock(D, (q, f) => {
    const drawn = q >= T2 && q < T3, t = twos(q);
    vis(cam.root, !drawn); vis(line.root, drawn);
    if (drawn) {
      line.apply(q, f);
      const snap = Math.max(0, Math.sin((q - T2) * 7.2)), jump = Math.max(0, Math.sin((q - T2 - .25) * 7.2));
      dog.pose({ x: dAt.x - 26 * snap, y: dAt.y, rot: 1.6 * snap, sq: 1 - .012 * snap, parts: { head: -9 * snap + 5 * Math.sin(t * 21), tail: 15 * Math.sin(t * 17) } }, f);
      cat.pose({ x: cAt.x - 16 * jump, y: cAt.y, bob: 9 * jump, sq: 1 + .02 * jump, parts: { tail: 9 * Math.sin(t * 9), head: 5 * jump, paw: 20 * Math.sin(t * 13) } }, f);
    } else {
      // the rhyme goes from goose to goose: each nods through her line and the others lean in to hear it
      const say = (a, b) => between(q, a, b) ? 1 : 0, nod = Math.abs(Math.sin(t * 8));
      const c = say(T3 + .3, T3 + 1.6), d = say(T4, T4 + 1.3), a = say(T5 + .3, T5 + 2.4), hear = span(q, T3 - .1, T3 + .5) * (1 - span(q, T5 + 2.4, T5 + 3));
      const honk = between(q, TH, TH + .5) ? 1 : 0, gone = span(q, TH + .85, TH + 1.0), turn = span(q, TH + .3, TH + .55);
      garden.act(q, f, {
        necks: { gooseB: hear * (4 * c - 5) , gooseC: hear * (-7 + 9 * nod * c + 14 * d), gooseD: hear * (-5 - 9 * nod * d), gooseA: 6 * hear * d + (q > TH - .35 ? 8 : 0) - 12 * honk },
        bob: { gooseC: 7 * nod * c, gooseD: 7 * nod * d }, bill: Math.max(honk, a * nod * .8, hear * .15), hideA: gone,
        dog: { shut: blinking(q, [3.9, 5.0, T5 + 1.2]), flicks: [1.9, 4.3, TH + .1], head: -3 * (1 - span(q, 3.2, 4.2)) + 4 * turn, ear: 5 * turn, puff: turn * Math.max(0, Math.sin(q * 6)) },
        wind: 1 + .9 * peak(q, .9, 1.2) });
    }
    turn(q);
  });
}
