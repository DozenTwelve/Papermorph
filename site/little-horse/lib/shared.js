/* shared.js — what every scene of the book uses: timing helpers and painted props. Put the book's
   recurring places and props here too (a classroom or a street built the same way whenever it appears, so the staging
   matches across cuts): a function like `function room(p) { const cam = paperCam(p, 'room'); … return { cam, … }; }`. */
'use strict';
// A joined scene's timings (join.py), or an error naming the scenes timings.js has: a misspelt scene or clip would
// otherwise give NaN, and a mouth that never opens or an action that never happens shows no error at all
function sceneTimes(scene, what) {
  const T_ = TIMINGS[scene];
  if (!T_) throw new Error(`${what}: no scene '${scene}' in timings.js (${Object.keys(TIMINGS).join(', ')})`);
  return T_;
}
// Beat-clock time of `t` seconds into clip `clip` of a joined scene whose speech starts `pre` s in (join.py's `parts`).
const clipAt = (scene, pre, clip, t = 0) => { const P_ = sceneTimes(scene, 'clipAt').parts || {};
  if (!(clip in P_)) throw new Error(`clipAt: no clip '${clip}' in ${scene} (${Object.keys(P_).join(', ')})`); return pre + P_[clip] + t; };
// Beat-clock time of a [[mark]] in a joined scene ('clip.mark', join.py's marks).
const markAt = (scene, pre, mark) => { const M_ = sceneTimes(scene, 'markAt').marks || {};
  if (!(mark in M_)) throw new Error(`markAt: no mark '${mark}' in ${scene} (${Object.keys(M_).join(', ') || 'none: put [[mark]] in the narration and rerun join.py'})`); return pre + M_[mark]; };
// Beat-clock time of the n-th caption cue (one per sentence) of a joined scene: for cutting on sentences.
const cueAt = (scene, pre, n) => { const C_ = sceneTimes(scene, 'cueAt').cues || [];
  if (!C_[n]) throw new Error(`cueAt: ${scene} has ${C_.length} cues (0..${C_.length - 1}), not ${n}`); return pre + C_[n][0]; };
const onTwos = q => Math.floor(q * FPS / 2) % 2 ? 1 : -1;
const between = (q, a, b) => q >= a && q < b;
const tween = (q, t0, d, a, b) => a + (b - a) * span(q, t0, t0 + d);
// Who is speaking: the mouth for this frame from the listed clips of a joined scene, or 'X' (rest).
const lips = (q, scene, pre, ...clips) => { for (const c of clips) { const m = mouthAt(c, q - clipAt(scene, pre, c)); if (m !== 'X') return m; } return 'X'; };
// Chewing on twos: the mouth alternates between two shapes.
const chew = q => onTwos(q) > 0 ? 'chew' : 'A';

/* ---------- painted props (img/props/<name>.webp, from painted.py) ---------- */
// A picture at (x, y), w by h, to hold in a puppet's hand (holds: { key: svg }) or drop into prop().
const artSVG = (name, x, y, w, h) => `<image href="../img/props/${name}.webp" x="${x}" y="${y}" width="${w}" height="${h}"/>`;

/* ---------- this book's places ---------- */
// The river, side-on (books/little-horse/art/sets.js): the waterline and the bed under it, so a wader's hooves stand on
// the bed and the water layer covers whatever is below the line.
const WATER = 720;
const RIVER_BED = x => x < 600 ? 700 : x < 690 ? 700 + 20 * (x - 600) / 90 + 18 * ((x - 600) / 90) ** 2
  : x < 1230 ? 738 + 48 * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - 690) / 540))) ** .8 : x < 1320 ? 738 - 32 * (x - 1230) / 90 : 706;
// A camera on one of the book's sets with the puppets' plane where it belongs: at the river the puppets stand in front
// of the tree (Squirrel sits on its branch) and behind the water and the near faces of the banks.
const setCam = (p, set, v0 = {}) => paperCam(p, set, v0, set === 'river' ? { after: 'tree' } : {});

// The mill's water wheel, a paper wheel that turns on the scene clock: wheel(q) poses it.
function millWheel(parent, x = 1340, y = 650, r = 150) {
  const spokes = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return `<path d="M0,0 L${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}" stroke="#6e4a30" stroke-width="12"/>`; }).join('');
  const paddles = Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8; return `<rect x="-9" y="${-r - 26}" width="18" height="40" fill="#8a5a36" transform="rotate(${(a * 180 / Math.PI).toFixed(1)})"/>`; }).join('');
  const g = prop(parent, `<g filter="url(#paper)">${paddles}<circle r="${r}" fill="none" stroke="#7a5236" stroke-width="14"/><circle r="${r * .62}" fill="none" stroke="#7a5236" stroke-width="8"/>${spokes}<circle r="22" fill="#5a3b24"/></g>`);
  return q => tf(g, `translate(${x},${y}) rotate(${(q * 24 % 360).toFixed(1)})`);
}
