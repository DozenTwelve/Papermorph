/* scene1.js — the first plate (p12): "This is the Cat, …". The camera moves for the words: to the cat as it is named,
   down past its nose to the ear of barley on "Malt", out to the whole room on "House". Then a dog barks outside. */
'use strict';
const PRE1 = 3.0;
sfx('scene1', 0, 'room', .35, { loop: true });

function scene1(p, D, m) {
  const T2 = m('cat.rat') - .4, T3 = m('cat.malt') - .45, T4 = m('cat.house') - .2, TB = clipAt('scene1', PRE1, 'hush1', .25);
  const cam = paperCam(p, 'kitchen', { x: 800, y: 450, z: .47 });
  cam.to({ x: 760, y: 500, z: 1.0 }, .7, 2.9)
    .to({ x: 925, y: 545, z: 1.32 }, T2 - .1, .6)
    .cut({ x: 585, y: 640, z: 1.75 }, T3).to({ x: 655, y: 830, z: 2 }, T3 + .15, 1.2)
    .to({ x: 800, y: 450, z: .47 }, T4, 2.7)
    .cut({ x: 610, y: 540, z: 1.6 }, TB + .45).to({ x: 600, y: 545, z: 1.7 }, TB + .45, 2);
  const things = {}, at = {};
  for (const n of ['appleL', 'apple1', 'apple2', 'barley']) { things[n] = cutPuppet(cam.stage, n); at[n] = pagePos('kitchen', n); }
  const cat = jackCat(cam.stage);
  const turn = pageTurn(p, D - .1, .45, 'in', JACK_PAPER);
  sfx('scene1', T3 + 1, 'sniff', .5); sfx('scene1', TB, 'woof-mf', .6); sfx('scene1', TB + .3, 'tock', .35); sfx('scene1', D - .1, 'page', .4);

  const JUMP = T2 + 1.55;   // on "Rat": she shoots forward, and it is over
  sfx('scene1', JUMP, 'whoosh', .35);
  stopClock(D, (q, f) => {
    cam.apply(q, f);
    const hunt = span(q, T2 + .2, T2 + .5) * (1 - span(q, JUMP - .1, JUMP)), pounce = span(q, JUMP - .05, JUMP + .1) * (1 - span(q, T3 - .1, T3)), sniff = span(q, T3 + .7, T3 + 1) * (1 - span(q, T4 - .1, T4 + .2)), heard = span(q, TB + .1, TB + .25);
    const puff = sniff * Math.max(0, Math.sin(twos(q) * 13));
    cat.act(q, f, { pounce, wiggle: hunt, lash: Math.max(hunt, pounce * .5, heard * .9), nose: -1.5 * hunt - 6 * pounce + 2.2 * puff + 6 * heard, flat: Math.max(hunt * .25, heard), shut: blinking(q, [1.5, T4 + .5]), flicks: [2.2, T4 + 1.4] });
    things.barley.pose({ x: at.barley.x, y: at.barley.y, rot: 5 * puff + sniff * 1.5 * Math.sin(twos(q) * 9) }, f);
    const rock = q > TB + .3 ? 9 * Math.exp(-(q - TB - .3) * 1.6) * Math.sin((q - TB - .3) * 9) : 0;
    things.apple1.pose({ x: at.apple1.x + rock * 1.4, y: at.apple1.y, rot: rock }, f);
    for (const n of ['appleL', 'apple2']) things[n].pose({ x: at[n].x, y: at[n].y, rot: rock * .4 }, f);
    turn(q);
  });
}
