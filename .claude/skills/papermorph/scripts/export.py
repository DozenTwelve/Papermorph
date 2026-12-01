#!/usr/bin/env python3
"""Export a chapter (a lesson, a picture-book episode, a documentary or a short) as an MP4 video with an .srt caption file, for video sites.

    uv run --with playwright --with numpy export.py ch12 --url http://localhost:8765/<book>/ --out OUT
    ... --fps 30 --height 1080 --link https://example.org/<book>/ch12/   # a lesson: its address on the end card
    ... --lufs -14 (the sound's loudness; default -16, off: as mixed) --to scene1 (stop after that beat)

The engine draws every frame as a pure function of the beat time, so frames are rendered by seeking, not by
recording playback: the video is exact and the same on every run. The sound is mixed the way the page plays it:
each beat's clip from its `pre` on, and in a film (a picture book or a documentary) the sfx() effects (cut at the end
of their scene, as a scene change stops them; a bed, { loop: true }, laid again and again to its `to` or the beat's end) and the BGM tracks with their crossfades, ducking and MUSIC_OFF. Question beats (quick
checks and practice) are left out, and then the video ends on a card saying they are in the interactive lesson
(--link adds its address; such a lesson plays no music() on the page, so none in the video either); in a film with interactive moments (CHAPTER.film, e.g. the reader fires a rifle) they stay in,
each holding its picture for its `hold` seconds (1.5 by default; the scene's breathing and blinking go on and its beds
play, the music up at 70 %, as the page plays it while it waits) before the next beat plays as if the reader had acted. A beat with `video: false` in its fourth slot is left
out, and `video: S` ends it S seconds into its clock, sound and captions cut there, with no wait: a game that only
works on the page (a listen-and-find stop, findWords) stays out of the video. With --link and no question beats left
out (a picture book or a film, which otherwise ends on its own last scene), it adds a 4 s card with the title and
the link only: leave --link off a film.

Loudness: the mix is levelled to --lufs integrated (default -16, a level video sites and phones play without turning
it up much; YouTube plays louder ones at -14) with its true peak under -1.5 dBTP, by a gain and a limiter as level.py
levels a clip; the run prints the loudness before and after, and of the finished MP4. --lufs off keeps the mix as the
page plays it (a picture book's comes out near -19), turned down as a whole only if it would clip.

The sound comes from the engine's own lists (sfx(), music(), MUSIC_OFF and MUSIC_UP_IN_PRE as window properties). A
page that declares its own SFX, BGM of the engine's kind (a list; a number such as const BGM = .4 is a gain and hides
nothing), sfx(), music() or MUSIC_OFF (an older book's sound player) hides them from the engine: the
run names each such global and says that sound is not in the video.
Odd sizes (an upright --height 720 is 405 wide) are cut to even ones, as H.264 needs. The video is written to
OUT/chNN.tmp.mp4 and renamed when done, so a failed run leaves an earlier OUT/chNN.mp4 alone. Captions go out as
OUT/chNN.srt to upload with the video; --captions also burns them in, as the page draws them with captions on (its own
font, box and place, a foreign line's subtitle too), with no ffmpeg subtitle filter, which many ffmpeg builds lack
(Homebrew's ffmpeg 9 has neither subtitles nor drawtext). --stems also writes OUT/chNN.voice.wav, .effects.wav and
.music.wav, each as the page plays it before the mix is levelled: a bed or an effect measured against the voice. A file the page asks for and the server lacks (a set, a puppet, a picture not copied into site/) stops the run
before any frame is drawn, naming the beat and the URL, as check.py would. Needs ffmpeg; serve the site over HTTP first (a wrong port or book path stops
the run with a plain message). A page load, script or screenshot that takes over --timeout seconds (default 120; a busy
machine draws slowly) stops the run with a message naming the pass, beat and frame it was on, and exit status 1.

An upright film (a short) goes out with its source and AI-illustration tags (the page's ?tags query), since a video
leaves the page that credits them; --no-tags leaves them out. A landscape chapter shows them only with --query tags.

Speed: frames are shot by --jobs browsers at once (default: half the CPU threads, at most 8), frame f by browser
f % jobs, and written in order. The browsers ask for the GPU (Chromium falls back to software where there is none),
and the video goes to the first hardware H.264 encoder that works on this machine (NVENC, Quick Sync, AMF,
VideoToolbox), else libx264; the run prints which. --mib 25 makes a video for the web site, which Cloudflare Pages
hosts only up to 25 MiB: libx264 at the bitrate that fits the film's length into that size (it lands 10-25 % under),
which looks better at a given size than the hardware encoders and, at about 100 upright frames a second on its own,
is faster than the browsers draw. The run says when a video is over 25 MiB, and when --mib leaves a bitrate too low for a sharp picture.
"""
import argparse, asyncio, functools, json, os, shutil, subprocess, sys, tempfile, unicodedata, wave
import numpy as np
from pathlib import Path
from playwright.async_api import async_playwright, TimeoutError as PlaywrightTimeout
from browsers import IMAGES_READY, answers, exe, missing
import level as lv

END_SECONDS = 4
PEAK = -1.5   # true-peak ceiling of a levelled mix, dBTP
BED_OVERLAP = .5   # as the engine's: a looping bed's next lay starts this long before the last one ends
FLAT = '#frame { border-radius: 0 !important; box-shadow: none !important; }'   # square corners in the video

END_CARD = """([link, asks]) => {
  const d = document.createElement('div');
  d.id = 'exportEnd';
  d.style.cssText = 'position:absolute;left:0;top:0;width:'+SW+'px;height:'+SH+'px;display:flex;flex-direction:column;' +
    'align-items:center;justify-content:center;gap:26px;background:var(--board,#1d2b27);color:var(--chalk,#ece8dc);' +
    'font-family:inherit;text-align:center;z-index:50';
  const kicker = translate('chapterNumber', { n: CHAPTER.label ?? CHAPTER.number });   // Arabic letters join: not spaced out
  d.innerHTML = `<div style="font-size:30px;opacity:.65;letter-spacing:${typeof isRTL === 'function' && isRTL(kicker) ? 0 : '.08em'};text-transform:uppercase">${kicker}</div>
    <div style="font-size:64px;font-weight:600;max-width:${SW - 300}px">${CHAPTER.title}</div>
    ${asks ? `<div style="font-size:34px;opacity:.85;margin-top:30px">${translate('checksInLesson')}</div>` : ''}
    ${link ? `<div style="font-size:30px;opacity:.65">${link}</div>` : ''}`;
  document.getElementById('frame').append(d);
}"""


RATE = 44100


def rtl_letter(c):
    return c.isalpha() and unicodedata.bidirectional(c) in ('R', 'AL')


def rtl_marked(text, rtl_film=False):
    """An .srt line whose first letter is Arabic or Hebrew, begun with a right-to-left mark (U+200F): many players lay
    out a subtitle left to right, and a line that starts or ends with a number, a Latin name or a stop then reads out
    of order. In a right-to-left film (rtl_film: most of its lines are) a line that a Latin word opens is marked too
    when its Arabic words are at least as many as its Latin ones, as the engine's isRTL decides: 'Newton قال ذلك' is
    an Arabic line, 'The word is كتاب.' is not. A line that already begins with a direction mark (U+200F or U+200E)
    and other lines are left as they are."""
    def mark(line):
        first = next((c for c in line if c.isalpha()), '')
        if not first or line[:1] in ('\u200f', '\u200e'):
            return line
        words = [w for w in line.split() if any(c.isalpha() for c in w)]
        rtl = sum(any(map(rtl_letter, w)) for w in words)
        return '\u200f' + line if rtl_letter(first) or rtl_film and rtl and 2 * rtl >= len(words) else line
    return '\n'.join(mark(line) for line in text.split('\n'))

# H.264 encoders, first that works wins; a listed hardware encoder can still fail (no such GPU), so each is tried
ENCODERS = [('h264_nvenc', ['-preset', 'p5', '-rc', 'vbr', '-cq', '20', '-b:v', '0']),
            ('h264_qsv', ['-global_quality', '20']),
            ('h264_amf', ['-rc', 'cqp', '-qp_i', '20', '-qp_p', '20']),
            ('h264_videotoolbox', ['-q:v', '65']),
            ('libx264', ['-crf', '20', '-preset', 'medium'])]


def encoder():
    for name, opts in ENCODERS:
        if subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=s=256x256:d=0.1', '-pix_fmt', 'yuv420p',
                           '-c:v', name] + opts + ['-f', 'null', '-'], capture_output=True).returncode == 0:
            return name, opts
    sys.exit('ffmpeg has no working H.264 encoder')


@functools.lru_cache(maxsize=None)
def decode(src):
    """Any audio file or URL as float32 stereo samples at RATE."""
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'], capture_output=True)
    if r.returncode:   # a beat not voiced yet, or a moved effect: say which file
        sys.exit(f'{src}: ffmpeg could not read it ({r.stderr.decode(errors="replace").strip().splitlines()[-1] if r.stderr.strip() else "no output"})')
    raw = r.stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2)


def put(track, at, clip, gain=1.0, stop=None):
    """Add clip into track from `at` seconds, cut at `stop` seconds."""
    i = round(at * RATE); j = min(len(track), i + len(clip), round(stop * RATE) if stop is not None else len(track))
    if j > i: track[i:j] += clip[:j - i] * gain


def srt_time(t):
    ms = round(t * 1000)
    return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}'


SFX_JS = "SND.sfx.map(e => ({...e, src: new URL(`audio/sfx/${e.name}.mp3`, location.href).href}))"

# A page's own sound globals (an older book's player, or a const the engine cannot see): each hides its sound from the
# engine's lists, which are what the video mixes. Indirect eval reads a page's const/let as the page's code does.
CLASH_JS = """(() => {
  const own = n => { try { return (0, eval)(n); } catch { return undefined; } }, out = [];
  for (const [n, v] of [['SFX', SND.sfx], ['SFX_BED', SND.bed], ['BGM', SND.bgm]])
    if (typeof own(n) === typeof v && own(n) !== v) out.push(`${n} (the page's own, not the engine's sfx()/music() list)`);
  for (const [n, k] of [['sfx', 'SND.sfx'], ['music', 'SND.bgm']])
    if (typeof own(n) === 'function' && !String(own(n)).includes(k)) out.push(`${n}() (the page's own, replacing the engine's)`);
  for (const n of ['MUSIC_OFF', 'MUSIC_UP_IN_PRE', 'MUSIC_UP', 'MUSIC_LEVELS'])
    if (own(n) !== undefined && own(n) !== window[n]) out.push(`${n} (a const or let: the engine reads window.${n})`);
  return out;
})()"""


QUERY = ''   # extra page query (--query), e.g. 'tags&'
STEP = 'opening the chapter'   # what the run is doing, named when a step times out


async def open_beat(pg, base, i):
    await pg.goto(f'{base}?{QUERY}beat={i}&t=0')
    await pg.add_style_tag(content=FLAT)
    await pg.evaluate(IMAGES_READY)   # a scene's set or puppets decoded before its first frame is shot
    await pg.wait_for_timeout(300)


async def main(a):
    global QUERY, STEP
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    a.url = a.url.rstrip('/') + '/'
    base = f'{a.url}{a.chapter}/index.html'
    answers(base)   # a wrong port or book path stops here with a plain message, not a page error
    async with async_playwright() as p:
        kw = exe(); kw['args'] = kw.get('args', []) + ['--enable-gpu']   # headless Chromium draws in software unless asked
        b = await p.chromium.launch(**kw)
        # The stage is 1600 x 900, or 900 x 1600 for a book with <html data-stage="portrait">.
        probe = await b.new_page(); probe.set_default_timeout(a.timeout * 1000)
        await probe.goto(base + f'?{QUERY}beat=0&t=0')
        sw, sh = await probe.evaluate('[SW, SH]')
        await probe.close()
        if sh > sw and not a.no_tags and 'tags' not in QUERY.split('&'):
            QUERY = 'tags&' + QUERY; print('upright film: source and AI tags shown (--no-tags leaves them out)')
        scale = (a.height or 1080 * sh / min(sw, sh)) / sh
        # The page fits the stage plus its control strip at scale 1, rendered at the requested height.
        pg = await b.new_page(viewport={'width': sw + 40, 'height': sh + 100}, device_scale_factor=scale)
        pg.set_default_timeout(a.timeout * 1000)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        missing(pg, errs.append)   # a picture the server lacks would leave a hole in the video: named, and the run stops
        await pg.goto(base + f'?{QUERY}beat=0&t=0'); await pg.wait_for_timeout(500)
        if errs:
            sys.exit('at load:\n  ' + '\n  '.join(dict.fromkeys(errs)) + ('\n  a missing file would leave a hole in the video: copy it '
                     'into site/ or fix its path' if any(e.startswith('missing file') for e in errs) else ''))
        if clash := await pg.evaluate(CLASH_JS):
            print('warning: the page declares sound globals of its own, which the engine does not play and the video leaves out:\n  '
                  + '\n  '.join(clash) + '\n  move that sound to the engine\'s sfx() and music(), or set window.MUSIC_OFF', flush=True)
        info = await pg.evaluate("""({lang: CHAPTER.language || 'en', film: !!CHAPTER.film,
          beats: BEATS.map(b => ({id: b.id, ask: !!b.ask, pre: b.pre || 0, hold: b.hold ?? null, video: b.video ?? null,
            find: !!b.ask && /findWords/.test(String(b.ask))})),
          bgm: SND.bgm.map(m => ({src: m.a.src, beats: m.beats, gain: m.gain, fade: m.fade ?? .8})),
          upInPre: window.MUSIC_UP_IN_PRE || false, levels: window.MUSIC_LEVELS || {}})""")
        # a film's question beats (CHAPTER.film: the reader acts, e.g. fires) stay in the video: their picture holds `hold` s
        # (BEATS[i].hold, 1.5 by default) where the page waits for the reader, then the next beat plays as if they had acted
        beats = [(i, x['id']) for i, x in enumerate(info['beats']) if (not x['ask'] or info['film']) and x['video'] is not False]
        # `video` in a beat's fourth slot: false leaves it out of the video; a number (seconds on its clock) ends it
        # there, its sound and captions cut, with no wait (a point-and-read game that only works on the page)
        if a.to:   # a first part of the film: every beat up to this one, so the music stands where the film has it
            ids = [x['id'] for x in info['beats']]
            if a.to not in ids: sys.exit(f'--to {a.to}: no such beat; the beats are {", ".join(ids)}')
            beats = [(i, bid) for i, bid in beats if i <= ids.index(a.to)]
            print(f'up to {a.to}: {len(beats)} beats')
        last = beats[-1][0] if beats else -1
        skipped = [x['id'] for i, x in enumerate(info['beats']) if x['video'] is False and i <= last]
        if skipped: print(f'left out of the video (video: false): {", ".join(skipped)}')
        for i, bid in beats:   # a game the video cannot play, left in: it holds its picture as if a reader had tapped
            if info['beats'][i]['find'] and info['beats'][i]['video'] is None:
                print(f'warning: {bid} is a listen-and-find stop (findWords) with no `video` in its fourth slot: the video holds its '
                      'waiting picture, then plays on; give it video: false, or video: S to keep its lead-in line', flush=True)
        info['sfx'] = []
        asks = not info['film'] and any(x['ask'] for x in info['beats'])   # a lesson's questions, left out: the end card says where they are
        if asks and info['bgm']:   # the engine plays no music in a lesson with questions, so neither does the video
            print('a lesson with questions: its music() is not played (as on the page)'); info['bgm'] = []
        box = await pg.locator('#stage').bounding_box()
        clip = {k: box[k] for k in ('x', 'y', 'width', 'height')}
        audio_dir = Path(tempfile.mkdtemp(prefix='export-'))
        video, part = out / f'{a.chapter}.mp4', out / f'{a.chapter}.tmp.mp4'   # renamed to video when the encoder is done
        # Pass 1: the sound track and the captions, beat by beat at the beat's length on screen.
        end_s = END_SECONDS if asks or a.link else 0   # a picture book ends on its own last scene
        lengths, starts, counts, music_off, music_up, cues, offset, waits, silent = [], [], [], [], [], [], 0.0, {}, set()
        for i, bid in beats:
            STEP = f'pass 1 (the sound), beat {bid}'
            await open_beat(pg, base, i)
            if errs:   # pass 1 opens every beat, so a missing file stops the run before any frame is drawn
                sys.exit(f'beat {bid}: ' + '\n  '.join(dict.fromkeys(errs)) + '\n  the video would show a hole there: copy the '
                         'file into site/ or fix its path (check.py lists every missing file of the chapter)')
            # the cues as the page shows them, a long sentence in short pieces (ENGINE.captionCues, engine-v2.14)
            end, T, C = await pg.evaluate('[P.end, TIMINGS[BEATS[P.i].id], typeof ENGINE === "undefined" ? null : ENGINE.captionCues?.(BEATS[P.i].id)]')
            if C is None:
                if bid == beats[0][1]: print('warning: the page\'s engine has no captionCues (older than engine-v2.14): '
                                                  'the .srt keeps each sentence whole; sync the engine (engine.py) for short pieces', flush=True)
                C = T['cues']
            if T.get('silent'): silent.add(bid)   # { dur } in the beat's fourth slot: no clip, its sound is silence
            cut = info['beats'][i]['video']
            if isinstance(cut, (int, float)) and not isinstance(cut, bool): end = min(end, cut)
            elif info['beats'][i]['ask']:   # from P.end the page waits
                waits[bid], hold = end, info['beats'][i]['hold']
                end += 1.5 if hold is None else hold
            # a scene lists its sfx() when its beat is built, so they are collected beat by beat
            for e in await pg.evaluate(SFX_JS):
                if e not in info['sfx']:
                    info['sfx'].append(e)
            pre = info['beats'][i]['pre']
            # frames counted on the running clock, so rounding never drifts the picture away from the sound
            count = round((offset + end) * a.fps) - round(offset * a.fps)
            lengths.append(end); starts.append(offset); counts.append(count)
            music_off.append(await pg.evaluate('([id, n, fps]) => Array.from({length: n}, (_, f) => !!window.MUSIC_OFF?.[id]?.(f / fps))',
                                               [bid, count, a.fps]))
            music_up.append(await pg.evaluate('([id, n, fps]) => Array.from({length: n}, (_, f) => !!window.MUSIC_UP?.[id]?.(f / fps))',
                                              [bid, count, a.fps]))
            for k, c in enumerate(C):   # [t, text, end?]: the page shows it at pre + t
                stop = c[2] if len(c) > 2 and c[2] is not None else C[k + 1][0] if k + 1 < len(C) else T['dur']
                if pre + c[0] < end: cues.append((offset + pre + c[0], offset + pre + min(stop, end - pre), c[1]))
            offset += end
        total = offset + end_s
        # three stems (voice, effects, music), summed into the mix; --stems writes each at the level the page plays it
        voice, effects, score = (np.zeros((round(total * RATE) + 1, 2), np.float32) for _ in range(3))
        for k, (i, bid) in enumerate(beats):
            o, pre = starts[k], info['beats'][i]['pre']
            if bid not in silent: put(voice, o + pre, decode(f'{a.url}{a.chapter}/audio/{info["lang"]}/{bid}.mp3'), 1, o + lengths[k])
            for e in info['sfx']:   # effects sit at half volume under the voices; a new scene stops them
                if e['beat'] != bid: continue
                fx = decode(e['src'])
                if e.get('loop'):   # a bed: laid again every (its length - BED_OVERLAP) s to `to`, else the beat's end and its hold
                    stop = lengths[k] if e.get('to') is None else min(lengths[k], e['to'])
                    step, at = max(.5, len(fx) / RATE - BED_OVERLAP), e['at']
                    while 0 <= at < stop:
                        put(effects, o + at, fx, .5 * e['vol'], o + stop); at += step
                elif 0 <= e['at'] < waits.get(bid, lengths[k]):   # a one-shot due past the beat's own end never plays
                    put(effects, o + e['at'], fx, .5 * e['vol'], o + lengths[k])
        # music: the engine's music player (soundTick), frame by frame: crossfades of the track's `fade` (0.8 s by default), ducked to 30 % in a
        # scene with voices; with MUSIC_UP_IN_PRE (true, or a list of beat ids) the music comes up to 70 % while a beat's
        # picture runs before its narration, in the moments MUSIC_UP marks, and in a film while the page waits for the
        # reader (the hold); MUSIC_LEVELS { under, open } gives those two levels in dB
        fps, n = a.fps, sum(len(m) for m in music_off)
        frames_id = [bid for k, (_, bid) in enumerate(beats) for _ in music_off[k]]
        frames_t = [f / fps for m in music_off for f in range(len(m))]
        frames_off = [x for m in music_off for x in m]
        frames_up = [x for m in music_up for x in m]
        lv_ = info['levels'] or {}
        under = 10 ** (lv_['under'] / 20) if lv_.get('under') is not None else .3
        open_ = 10 ** (lv_['open'] / 20) if lv_.get('open') is not None else .7
        beat_len = {bid: lengths[k] for k, (_, bid) in enumerate(beats)}
        beat_pre = {x['id']: x['pre'] for x in info['beats']}
        for m in info['bgm']:
            song, v, duck, pos = decode(m['src']), 0.0, .3, 0.0   # the engine starts at 30 % whatever the levels
            gain = np.zeros(n); at = np.zeros(n, int)
            for f in range(n):
                bid, t = frames_id[f], frames_t[f]
                current = bid in m['beats'] and not frames_off[f]
                v = max(0.0, min(1.0, v + (1 if current else -1) / fps / m['fade'])) if m['fade'] > 0 else float(current)   # 0: a cut
                up = info['upInPre']
                want = open_ if (up and (up is True or bid in up) and t < beat_pre[bid]) or t >= waits.get(bid, 1e9) or frames_up[f] else under
                duck += max(-1 / fps, min(1 / fps, want - duck))
                if current: pos = sum(beat_len.get(b, 0) for b in m['beats'][:m['beats'].index(bid)]) + t
                else: pos += 1 / fps
                # the song's sample for the frame's first track sample: while the song runs on with the film, the
                # frames' pieces of it then join sample to sample, at any --fps
                gain[f], at[f] = v * m['gain'] * duck, (round((pos - f / fps) * RATE) + round(f * RATE / fps)) % len(song)
            for f in np.nonzero(gain)[0]:
                # frame f covers track samples [round(f*RATE/fps), round((f+1)*RATE/fps)): at 24, 48 or 120 fps a frame is
                # not a whole number of samples, and a piece of round(RATE/fps) left a 1-sample gap or overlap (a click)
                i0, i1 = round(f * RATE / fps), round((f + 1) * RATE / fps)
                put(score, i0 / RATE, np.take(song, np.arange(at[f], at[f] + i1 - i0), axis=0, mode='wrap'), gain[f])
        track = voice + effects + score
        if a.stems:   # each stem as the page plays it, before the mix is levelled: measure a bed against the voice
            for name, x in (('voice', voice), ('effects', effects), ('music', score)):
                with wave.open(str(out / f'{a.chapter}.{name}.wav'), 'wb') as w:
                    w.setnchannels(2); w.setsampwidth(2); w.setframerate(RATE)
                    w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
            print(f'stems: {", ".join(f"{a.chapter}.{n}.wav" for n in ("voice", "effects", "music"))} in {out}, at the page\'s '
                  'levels (the mix is levelled after; apply its gain to compare with the MP4)', flush=True)
        peak = float(np.abs(track).max())
        if peak > 1: track *= .98 / peak   # a mix that would clip, turned down as a whole
        wav = mix = audio_dir / 'mix.wav'
        with wave.open(str(mix), 'wb') as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(RATE)
            w.writeframes((np.clip(track, -1, 1) * 32767).astype('<i2').tobytes())
        i0, tp0 = lv.measure(mix)[:2] if a.lufs is not None else (None, None)
        if i0 is not None and not np.isfinite(i0):   # nothing voiced yet: no loudness to level to
            print('the mix is silent (no clip, effect or music sounds): not levelled', flush=True); a.lufs = None
        if a.lufs is not None:   # levelled as level.py levels a clip: a gain, a limiter, measured and redone
            wav = audio_dir / 'track.wav'
            def render(g, lim):
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(mix), '-af', lv.limiter(g, lim), '-c:a', 'pcm_s16le', str(wav)], check=True)
                return lv.measure(wav)[:2]
            i1, tp1, g, lim = lv.level_to(render, a.lufs, PEAK, a.lufs - i0)
            print(f'loudness {i0:.1f} LUFS, {tp0:.1f} dBTP as the page mixes it; levelled to {i1:.1f} LUFS, {tp1:.1f} dBTP '
                  f'({g:+.1f} dB, limiter at {lim:.1f} dBFS; --lufs {a.lufs:g})'
                  + ('' if abs(a.lufs - i1) <= .5 else f': WARNING {a.lufs - i1:+.1f} LU from the target, the limiter holds it back'), flush=True)
        # Pass 2: frames, shot by --jobs browsers at once and piped in order into the encoder with the audio track.
        if a.mib:   # 5 % kept back for the container; the audio is 160k
            kbps = int(a.mib * 2 ** 23 * .95 / total / 1000) - 160
            if kbps < 1000:
                print(f'note: {a.mib:g} MiB over {total / 60:.1f} min leaves {kbps} kb/s for the picture, which blurs a '
                      'busy 1080p frame (a 1.5-minute short gets about 2000)', flush=True)
            codec, opts = 'libx264', ['-b:v', f'{max(kbps, 100)}k', '-maxrate', f'{2 * max(kbps, 100)}k',
                                      '-bufsize', f'{2 * max(kbps, 100)}k', '-preset', 'medium']
        else:
            codec, opts = encoder()
        print(f'encoder {codec}, {a.jobs} browsers', flush=True)
        enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', str(a.fps), '-c:v', 'mjpeg',
                                '-i', '-', '-i', str(wav),
                                # H.264 wants even sizes; the JPEG frames are full range, and a full-range MP4 plays too
                                # bright in some browsers: convert to limited range BT.709 and tag it so
                                '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2:in_range=pc:in_color_matrix=bt601'
                                ':out_range=tv:out_color_matrix=bt709,format=yuv420p',
                                '-c:v', codec, '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709',
                                '-color_primaries', 'bt709', '-color_trc', 'bt709',   # hardware encoders drop these, so also:
                                '-bsf:v', 'h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1'
                                ':video_full_range_flag=0'] + opts +
                               ['-c:a', 'aac', '-b:a', '160k', '-shortest', str(part)],
                               stdin=subprocess.PIPE)
        pages, more = [pg], []
        for _ in range(a.jobs - 1):
            more.append(await p.chromium.launch(**kw))
            w = await more[-1].new_page(viewport={'width': sw + 40, 'height': sh + 100}, device_scale_factor=scale)
            w.set_default_timeout(a.timeout * 1000)
            w.on('pageerror', lambda e: errs.append(str(e)))
            missing(w, errs.append)
            pages.append(w)
        opened, last = {}, {}

        async def shoot(w, i, f):
            global STEP
            STEP = f"pass 2 (the frames), beat {info['beats'][i]['id']} frame {f}"
            if opened.get(w) != i:
                await open_beat(w, base, i); opened[w], last[w] = i, -1
                if a.captions:   # the page's own captions, drawn as a reader with captions on sees them
                    await w.add_style_tag(content='.paused-mark { display: none !important; }')
                    await w.evaluate('P.started = true; setCaptions(true, false)')
            # evalTo only runs forward and a tween takes its start value when first reached, so overlapping tweens
            # depend on the frames before: each browser steps every frame since its last shot, as one browser would
            # past a film ask's wait start the beat's clock stays at its end and the engine draws the wait (P.idleAt), so
            # the puppets breathe and blink through the hold as on the page
            await w.evaluate('([ts, wait]) => { for (const t of ts) { if (wait !== null && t > wait && P.idleAt) { P.t = wait; evalTo(wait); P.idleAt(t - wait); } else { P.t = t; evalTo(t); } } }',
                             [[g / a.fps for g in range(last[w] + 1, f + 1)], waits.get(info['beats'][i]['id'])])
            last[w] = f
            if a.captions:   # the engine sets the caption on its next animation frame
                await w.evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
            return await w.screenshot(clip=clip, type='jpeg', quality=92)

        jobs = [(k, i, f) for k, (i, _) in enumerate(beats) for f in range(counts[k])]
        frames, done = 0, 0
        try:
            for s in range(0, len(jobs), a.jobs):
                batch = jobs[s:s + a.jobs]
                for img in await asyncio.gather(*(shoot(pages[j], i, f) for j, (_, i, f) in enumerate(batch))):
                    enc.stdin.write(img)
                frames += len(batch)
                while done < len(beats) and frames >= sum(counts[:done + 1]):
                    print(f'{beats[done][1]}: {counts[done]} frames', flush=True); done += 1
            if end_s:
                STEP = 'the end card'
                await pg.evaluate(END_CARD, [a.link or '', asks])
                end = await pg.screenshot(clip=clip, type='jpeg', quality=92)
                for _ in range(end_s * a.fps):
                    enc.stdin.write(end)
            enc.stdin.close()
        except BrokenPipeError:   # the encoder stopped: its error is printed above
            pass
        enc.wait()
        shutil.rmtree(audio_dir, ignore_errors=True)
        for x in [b] + more:
            await x.close()
    with open(out / f'{a.chapter}.srt', 'w', encoding='utf-8') as f:
        rtl_film = 2 * sum(any(map(rtl_letter, line)) for _, _, line in cues) >= len(cues) > 0
        for k, (t0, t1, line) in enumerate(cues, 1):
            if k < len(cues): t1 = min(t1, cues[k][0])   # a cue ends where the next begins: video sites stack overlaps
            f.write(f'{k}\n{srt_time(t0)} --> {srt_time(t1)}\n{rtl_marked(line, rtl_film)}\n\n')
    if errs or enc.returncode:
        part.unlink(missing_ok=True)
        sys.exit(f'failed: {list(dict.fromkeys(errs))[:3]} encoder {enc.returncode}')
    part.replace(video)
    if a.lufs is not None:
        i2, tp2 = lv.measure(video)[:2]
        print(f'{video}: {i2:.1f} LUFS, {tp2:.1f} dBTP after the AAC encode')
    print(f'{video} ({total / 60:.1f} min, {frames} frames, {len(beats)} beats{"; question beats left out" if asks else ""}; '
          f'sound peak {peak:.2f}{f" turned down to 0.98 (x{.98 / peak:.2f}) so as not to clip" if peak > 1 else ""}) and {a.chapter}.srt')
    if (mib := video.stat().st_size / 2 ** 20) > (a.mib or 25):
        print(f'{video} is {mib:.1f} MiB, over ' + (f'--mib {a.mib:g}: export again with a lower --mib' if a.mib else
              'the 25 MiB Cloudflare Pages hosts: for the site, export again with --mib 25'))


if __name__ == '__main__':
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding='utf-8', errors='replace')
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('chapter', help='chapter folder under --url, e.g. ch12')
    ap.add_argument('--url', required=True, help='the book served over HTTP, e.g. http://localhost:8765/<book>/')
    ap.add_argument('--out', default='export', help='output folder')
    ap.add_argument('--fps', type=int, default=30)
    ap.add_argument('--jobs', type=int, default=max(1, min(8, (os.cpu_count() or 2) // 2)),
                    help='browsers shooting frames at once (default: half the CPU threads, at most 8)')
    ap.add_argument('--height', type=int, help='video height (default 1080 landscape, 1920 portrait)')
    ap.add_argument('--link', help='address of the interactive lesson, shown on the end card')
    ap.add_argument('--query', default='', help='extra page query, e.g. tags (the source and AI-illustration tags)')
    ap.add_argument('--lufs', default=-16.0, type=lambda v: None if v == 'off' else float(v),
                    help="integrated loudness of the video's sound (default -16; off: as the page mixes it)")
    ap.add_argument('--to', metavar='BEAT', help='stop after this beat (its id): a first part of the film, e.g. one scene to check')
    ap.add_argument('--no-tags', action='store_true', help="an upright film without its source and AI tags (shown by default)")
    ap.add_argument('--captions', action='store_true', help="burn the page's own captions into the frames (the .srt is written too)")
    ap.add_argument('--stems', action='store_true', help='also write the voice, effects and music stems as WAV, at the page\'s levels')
    ap.add_argument('--mib', type=float, metavar='M',
                    help='fit the video into M MiB with libx264 (25 for a video the web site hosts on Cloudflare Pages)')
    ap.add_argument('--timeout', type=float, default=120, metavar='S',
                    help='seconds a page load, script or screenshot may take before the run stops (default 120)')
    args = ap.parse_args()
    QUERY = args.query + '&' if args.query else ''
    args.url = args.url.rstrip('/') + '/'
    try:
        asyncio.run(main(args))
    except PlaywrightTimeout as e:
        sys.exit(f'stopped: {STEP} took over {args.timeout:g} s ({str(e).splitlines()[0]}). A busy machine is slow to draw: '
                 f'rerun with --timeout {args.timeout * 2:g} or fewer --jobs (now {args.jobs}); a page that hangs at the same beat every time has an error of its own')
