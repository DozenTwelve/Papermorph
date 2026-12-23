/* scene3.js — the listen-and-find stop on the second plate: the goose behind the wall asks. */
'use strict';
const PRE3 = .7;
let THINGS3 = [];   // filled each time the scene builds; findWords reads it
sfx('scene3', 0, 'birds', .4, { loop: true });

function scene3(p, D) {
  const garden = jackGarden(p, { x: 800, y: 450, z: .47 }), { cam, put, at } = garden;
  cam.to({ x: 900, y: 215, z: .66 }, .3, 2.6);   // the plate left of the middle: the fence's and the geese's words go on the paper beside it
  const TP = clipAt('scene3', PRE3, 'look', .55);
  // either rose is "a rose": whichever a child taps goes into the one group findWords knows, before it looks at the tap
  const rose = mk('g', {}, cam.stage), spare = mk('g', {}, cam.stage), roses = [put.rose2, put.rose1];
  const hold = r => { for (const o of roses) (o === r ? rose : spare).appendChild(o.g); }; hold(put.rose2);
  const pick = e => {
    if (!e.isTrusted || !e.target.closest?.('.findw')) return;
    const near = roses.find(o => { const b = o.g.getBoundingClientRect(); return e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom; });
    if (!near) return;
    hold(near);
    if (FIND.target === rose) return;   // asked for: findWords finds it in the group's box
    // asked for something else, the rose says its name like any other thing: its hit box may still lie on the other one
    e.stopPropagation(); e.preventDefault();
    document.querySelector('.findw rect[aria-label="rose"]').dispatchEvent(new PointerEvent('pointerdown', { clientX: e.clientX, clientY: e.clientY, bubbles: true, cancelable: true }));
  };
  document.addEventListener('pointerdown', pick, true); P.cleanup.push(() => document.removeEventListener('pointerdown', pick, true));
  const area = (x, y, width, height, parent = cam.stage) => mk('rect', { x, y, width, height, fill: 'transparent' }, parent);   // painted into the set
  const fence = area(1100, -195, 470, 200), tree = area(930, -455, 640, 210), wall = area(130, -60, 260, 280);
  THINGS3 = [{ g: rose, word: 'rose', side: 'right' }, { g: cam.layer('stone'), word: 'stone', side: 'right' }, { g: put.dog.g, word: 'dog', side: 'left' },
    { g: put.gooseA.g, word: 'goose', clip: 'q-me', talk: true, side: 'above' }, { g: put.gooseB.g, word: 'goose', side: 'above' }, { g: put.gooseC.g, word: 'goose', side: 'above' }, { g: put.gooseD.g, word: 'goose', side: 'below' },
    ...['leafR', 'leafT', 'leafM', 'leaf1'].map(n => ({ g: put[n].g, word: 'leaf', side: 'below' })), { g: fence, word: 'fence', side: 'right' }, { g: tree, word: 'tree', side: 'right' }, { g: wall, word: 'wall', side: 'left' }];
  const OPEN = { X: 0, A: .1, B: .4, C: .65, D: 1, E: .8, F: .5, G: .35, H: .6 };
  let lean = 0;

  stopClock(D, (q, f) => {
    const wait = q > D, out = span(q, TP, TP + .5), saw = wait && findSaw(), t = twos(q);
    // she leans towards what she asks for while the child looks, and nods as she speaks
    const goal = !wait || FIND.saying ? 0 : FIND.target === rose ? -13 : FIND.target === cam.layer('stone') ? 12 : FIND.target === put.dog.g ? 7 : 0;
    lean += (goal - lean) * .2;
    const talk = OPEN[findMouth()] ?? .3;
    garden.act(q, f, { hideA: 1 - out, bill: talk, necks: { gooseA: lean - 6 * talk + (q < TP + 1.5 ? 6 * Math.sin((q - TP) * 6) * out * (1 - span(q, TP + .8, TP + 1.5)) : 0), gooseB: saw ? 5 : -2, gooseC: saw ? -6 : 0, gooseD: saw ? -7 : 0 },
      dog: { shut: q % 4.3 > 4.1 || saw === put.dog.g, flicks: [Math.floor(q / 3.1) * 3.1 + 1.2], head: saw === put.dog.g ? 4 : 2 * Math.sin(t * .5), puff: saw === put.dog.g ? 1 : 0 } });
  });
}
