#!/usr/bin/env python3
"""Page errors, console messages and beat lengths of chapters in several browsers: the check before a review.

    uv run --with playwright python check.py ch03 [ch04 ...] --url http://localhost:8765/<book>/ [--browsers chromium,firefox]

In each browser every beat is opened (?beat=N) and drawn at its middle and its last frame, so errors from building a
beat and from its frame functions both show, each with the beat it came from. Prints the page errors and the files the page
asked for that the server lacks (missing file (404): URL, named as shot.py names them; any of either makes the exit
status 1), the console errors, and the console warnings apart, those known to be harmless marked: Chromium's "GPU
stall due to ReadPixels" (preserveDrawingBuffer, which the export needs), three.js's shader-info warning in Firefox, and
Firefox's "downloadable font: download failed ... status=2152398850" (NS_BINDING_ABORTED: the next ?beat= opened before a
font finished loading; the font loads on the next page, and a rerun is clean). Those marked so print as they come but
change nothing; a font error with another status is a real missing or broken font.

At those two frames and at the middle of each caption line, with captions on, the stage is also looked over: a text cut by the frame's edge (partly in
the picture, partly out: a title too wide for its place, a label pushed off) and a path tweened with d (drawn on) that
was not made to be drawn (no pathLength: put(e, { d }) on it draws nothing, so make it with path(..., { d: 0 })) count
as errors; a text under the caption (a label in the band captions take) is a warning, since a reader with captions on
cannot read it (not on a question beat, where the caption moves above the question's card). A text moving through the
edge (a whip pan, a title sliding in: over 2 px in the next .05 s) is passing and not counted; where it comes to rest is
looked over at a later frame. A prop whose words a close-up crops on purpose (a poster behind a speaker, a
screen at the edge of a single) carries data-cut on the text or its group, and is not counted.

On loading, the player's palette is checked: --chalk on --board and on --page under a contrast of 3 is an error (the
cover's title and the Play button vanish), and a stylesheet besides book.css that sets part of the palette is named.

Console errors count as errors too, apart from those marked harmless: the kits write a misspelt name (a meme, an icon, a
clip, a mouth) or a text that cannot fit as a console error naming it, and stand something in, so the page still plays;
a console warning is for a judgement (a picture drifting to its edge, a credit low in the frame).

Then, from the first browser, each beat's voice length (pre + its clip) against its real length (P.end). A beat runs to
its last tween plus the hold (0.6 s, or the page's <html data-hold>, read from the engine's HOLD), so a tween or a clockRun past D lengthens it silently: the overrun past voice + HOLD
is printed, and marked when over 1 s (a helper without the beat's D: clockRun(f, 0, { tail: true }) runs to the end
and never lengthens it). Mirrored beats meant to run alike show here too. A silent beat ({ dur: s }, no clip) counts
its dur as its voice and is labelled so.
"""
import argparse, asyncio, re, sys
from playwright.async_api import async_playwright
from browsers import LOAD_FAILED, answers, exe, firefox, missing, not_beats

HARMLESS = re.compile(r"GPU stall due to ReadPixels|THREE\.WebGLProgram|WEBGL_debug_renderer_info is deprecated"
                      r"|downloadable font: download failed.*status=2152398850")   # NS_BINDING_ABORTED: a seek cut the load off
HOLD = .6   # the engine's default, for a page whose engine predates HOLD
# the player's palette, once a chapter: words in --chalk on --board (the stage, the cover's title) and --board on --chalk
# (the Play button) must read; a stylesheet other than book.css setting part of the set (an episode's own <style>
# darkening --board and leaving --chalk) is named, since that is how the palette came apart
PALETTE = r"""() => {
  const SET = ['--page', '--board', '--panel', '--edge', '--chalk', '--dim', '--faint'], out = [];
  const css = getComputedStyle(document.documentElement), c = document.createElement('canvas').getContext('2d');
  const rgb = v => { c.fillStyle = '#000'; c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lum = v => { const [r, g, b] = rgb(v).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const v = n => css.getPropertyValue(n).trim();
  for (const ground of ['--board', '--page']) {
    const r = ratio(v('--chalk'), v(ground));
    if (v('--chalk') && v(ground) && r < 3) out.push(['error', `--chalk (${v('--chalk')}) on ${ground} (${v(ground)}) has a contrast of ${r.toFixed(1)}: the cover's title, the Play button and the stage's words do not read; the palette is one set (lib/book.css), change its colours together`]);
  }
  for (const sh of document.styleSheets) {
    let rules; try { rules = [...sh.cssRules]; } catch { continue; }
    const file = sh.href ? sh.href.split('/').slice(-2).join('/') : 'the chapter\'s own <style>';
    if (/(^|\/)(book|engine)\.css$/.test(file)) continue;
    const set = SET.filter(n => rules.some(r => r.style && r.style.getPropertyValue(n)));
    if (set.length && set.length < SET.length) out.push(['warning', `${file} sets ${set.join(' ')} but not ${SET.filter(n => !set.includes(n)).join(' ')}: the player's palette is one set; set it whole in lib/book.css`]);
  }
  return out;
}"""
# the stage looked over at one frame: [[kind, beat-free message]], kind 'error' or 'warning'
LOOK = r"""async (t) => {
  setCaptions(true, false); if (!P.started) hideCover();
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));   // ui() puts the frame's caption up
  const st = document.getElementById('stage'), m = st.getScreenCTM(), k = m.a, out = [], seen = new Set();
  const F = { l: m.e, t: m.f, r: m.e + SW * k, b: m.f + SH * m.d };
  const cap = document.getElementById('caption'), C = cap && !cap.hidden && cap.textContent.trim() ? cap.getBoundingClientRect() : null;
  const shown = e => { let o = 1;
    for (let n = e; n && n !== st; n = n.parentElement) { const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden') return 0; o *= +s.opacity; }
    return o * +getComputedStyle(e).fillOpacity; };
  const clipped = e => { for (let n = e; n && n !== st; n = n.parentElement) if (n.hasAttribute('clip-path') || n.hasAttribute('mask') || n.hasAttribute('data-cut')) return true; return false; };   // data-cut: cropped on purpose
  const say = (kind, msg) => { if (!seen.has(msg)) { seen.add(msg); out.push([kind, msg]); } };
  const cut = [];   // [text, its box, the message]: an error only if the text is still there .05 s later
  for (const e of st.querySelectorAll('text')) {
    const str = e.textContent.trim(); if (!str || shown(e) < .5) continue;
    const b = e.getBoundingClientRect(); if (!b.width) continue;
    // a line typed word by word (film.js say()) is a group of one-word texts: name the line
    const up = e.parentElement, line = up && up !== st && up.children.length > 1 && [...up.children].every(c => c.tagName === 'text') ? up.textContent.replace(/\s+/g, ' ').trim() : str;
    const name = JSON.stringify(line.length > 40 ? line.slice(0, 39) + '…' : line);
    const inside = b.right > F.l && b.left < F.r && b.bottom > F.t && b.top < F.b;
    const over = { left: (F.l - b.left) / k, right: (b.right - F.r) / k, top: (F.t - b.top) / k, bottom: (b.bottom - F.b) / k };
    const [side, px] = Object.entries(over).sort((a, c) => c[1] - a[1])[0];
    if (inside && px > 2 && !clipped(e)) cut.push([e, b, `text ${name} runs ${Math.round(px)} px off the ${side} of the frame: set it smaller, shorter or further in`]);
    if (inside && C && !BEATS[P.i].ask && b.right > C.left + 2 && b.left < C.right - 2 && b.bottom > C.top + 2 && b.top < C.bottom - 2)
      say('warning', `text ${name} is under the caption: with captions on it cannot be read; keep the stage's own words above the caption band (y ${Math.round((C.top - F.t) / k)} here)`);
  }
  // a text moving through the edge (a whip pan, a title sliding in) is passing: one that moved over 2 px in .05 s is left;
  // where it comes to rest is a later frame, looked over in its turn (the frames go forward, so this step costs nothing)
  if (cut.length) {
    const t2 = Math.min(t + .05, P.end); P.t = t2; evalTo(t2);
    const texts = [...st.querySelectorAll('text')];   // found again by their words: a page drawn from strings makes new ones each frame
    for (const [e, b, msg] of cut) if (texts.some(x => x.textContent === e.textContent && (c => Math.max(Math.abs(c.left - b.left), Math.abs(c.top - b.top), Math.abs(c.width - b.width)) / k <= 2)(x.getBoundingClientRect())))
      say('error', msg);
  }
  for (const e of st.querySelectorAll('*')) if (e._st && e._st.d !== undefined && !e.hasAttribute('pathLength') && shown(e) > 0)
    say('error', `a <${e.tagName}> tweened with d (drawn on) has no pathLength, so it shows whole instead of drawing: make it with path(parent, d, attrs, { d: 0 })`);
  return out;
}"""


async def chapter(pg, cur, url):
    """[(beat id, voice length, real length)]; page errors and console messages land in cur."""
    cur.update(beat="(load)", errs=[], cons=[], miss=[], look=[], hold=HOLD)
    await pg.goto(f"{url}?beat=0&t=0"); await pg.wait_for_timeout(500)
    if msg := await not_beats(pg, url):
        if not cur["errs"]: cur["errs"].append(("(load)", msg))   # else the page stopped at load: its own errors say why
        return []
    try:
        for kind, msg in await pg.evaluate(PALETTE): cur["look"].append((kind, "(load)", msg))
    except Exception:
        pass   # a page that did not load says why below
    try:
        cur["hold"] = await pg.evaluate(f"typeof HOLD === 'number' ? HOLD : {HOLD}")
        ids = await pg.evaluate("BEATS.map(b => b.id)")
    except Exception as e:
        cur["errs"].append(("(load)", f"the page did not load: {str(e).splitlines()[0]}")); return []
    rows = []
    for i, bid in enumerate(ids):
        cur["beat"] = bid
        await pg.goto(f"{url}?beat={i}&t=0"); await pg.wait_for_timeout(300)
        try:
            end, pre, dur, quiet = await pg.evaluate("[P.end, BEATS[P.i].pre || 0, TIMINGS[BEATS[P.i].id].dur, !!TIMINGS[BEATS[P.i].id].silent]")
        except Exception as e:
            cur["errs"].append((bid, str(e).splitlines()[0])); continue
        # the middle and the last frame, then the middle of each caption line, where the stage is looked over again
        try:
            cues = await pg.evaluate("(() => { const b = BEATS[P.i], c = captionCues(b.id).map(c => c[0] + (b.pre || 0)); return c.map((t, k) => (t + (c[k + 1] ?? P.end)) / 2); })()")
        except Exception:
            cues = []
        for t in sorted([end / 2, end - .05] + [c for c in cues if 0 < c < end - .1]):   # forward: evalTo cannot go back
            try:
                await pg.evaluate(f"P.t = {t}; evalTo({t})")
            except Exception as e:
                cur["errs"].append((f"{bid} t={t:.2f}", str(e).splitlines()[0])); continue
            try:
                for kind, msg in await pg.evaluate(LOOK, t): cur["look"].append((kind, f"{bid} t={t:.2f}", msg))
            except Exception as e:
                cur["look"].append(("warning", bid, f"the stage could not be looked over: {str(e).splitlines()[0]}"))
        rows.append((bid + (" (silent)" if quiet else ""), pre + dur, end))
    return rows


def summary(items):
    """Each distinct message once: count and the first beat it came from."""
    out = {}
    for beat, msg in items:
        n, first = out.get(msg, (0, beat)); out[msg] = (n + 1, first)
    return [f"{msg[:300]}  ({'x%d, ' % n if n > 1 else ''}first in {first})" for msg, (n, first) in out.items()]


async def main(a):
    bad, lengths = 0, {}
    async with async_playwright() as p:
        for name in a.browsers.split(","):
            b = await (p.firefox.launch(**firefox()) if name == "firefox"
                       else p.chromium.launch(**exe()) if name == "chromium" else p.webkit.launch())
            pg = await b.new_page(viewport={"width": 1600, "height": 960}, reduced_motion="reduce")
            pg.set_default_timeout(120000)   # a loaded machine renders slowly; it is not an error
            cur = {}
            pg.on("pageerror", lambda e: cur["errs"].append((cur["beat"], str(e))))
            pg.on("console", lambda m: m.type in ("error", "warning") and not m.location.get("url", "").endswith("/favicon.ico")
                  and not m.text.startswith(LOAD_FAILED) and cur["cons"].append((m.type, cur["beat"], m.text)))
            missing(pg, lambda s: cur["miss"].append((cur["beat"], s)))   # counted as errors, as shot.py does
            for ch in a.chapters:
                url = f"{a.url}{ch}/"
                answers(url)
                rows = await chapter(pg, cur, url)
                lengths.setdefault(ch, (rows, cur.get("hold", HOLD)))
                errs, miss = summary(cur["errs"]), summary(cur["miss"])
                cerr = summary((bt, t) for k, bt, t in cur["cons"] if k == "error")
                warn = summary((bt, t) for k, bt, t in cur["cons"] if k == "warning")
                lerr = summary((bt, t) for k, bt, t in cur["look"] if k == "error")
                lwarn = summary((bt, t) for k, bt, t in cur["look"] if k == "warning")
                print(f"== {name} {ch}: {len(errs)} page errors, {len(miss)} missing files, {len(cerr)} console errors, {len(warn)} console warnings, "
                      f"{len(lerr)} on the stage, {len(lwarn)} under the caption")
                for e in errs: print("  page error   ", e)
                for e in miss: print("  missing      ", e)
                for e in cerr: print("  console error", ("[harmless] " if HARMLESS.search(e) else "") + e)
                for w in warn: print("  warning      ", ("[harmless] " if HARMLESS.search(w) else "") + w)
                for e in lerr: print("  stage        ", e)
                for w in lwarn: print("  caption      ", w)
                bad += len(errs) + len(miss) + len(lerr) + sum(not HARMLESS.search(e) for e in cerr)
            await b.close()
    for ch, (rows, hold) in lengths.items():
        if not rows: continue
        print(f"== {ch} beat lengths: voice (pre + clip) and real (P.end), overrun past voice + {hold:g} s hold")
        for bid, voice, end in rows:
            over = end - voice - hold
            print(f"  {bid:14s} voice {voice:6.2f}  real {end:6.2f}  {over:+6.2f}" + ("  <- lengthened: a tween or clockRun past D" if over > 1 else ""))
        print(f"  film {sum(e for _, _, e in rows):.2f} s")
    return 1 if bad else 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("chapters", nargs="+", help="chapter folders under --url, e.g. ch03")
    ap.add_argument("--url", required=True, help="the book, served: http://localhost:8765/<book>/")
    ap.add_argument("--browsers", default="chromium,firefox", help="comma-separated: chromium, firefox, webkit")
    a = ap.parse_args(); a.url = a.url.rstrip("/") + "/"
    sys.exit(asyncio.run(main(a)))
