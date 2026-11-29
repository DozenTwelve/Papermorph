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
