# Narration, voices and captions

Voices carry every book and everything else sits under them: music and effects that bury a line are what viewers notice first. Each tier's own use of sound is in its file (a picture book's mouths and scene clips in [stories.md](../picture-books/stories.md#sound), a film's tracks and real recordings in [films.md](../films/films.md#voice-and-music)); this file is the shared part.

## Contents

- The narration file
- Voices
- Length from words
- Levels
- Effects and music
- Captions and other languages

## The narration file

`content/<book>/chNN/narration.<lang>.json`, one entry per beat (each kit has a sample):

```json
{ "voice": "en-US-AndrewNeural", "rate": "-4%",
  "beats": { "intro": "Chapter five. [[sub]]Subtraction undoes addition.", "...": "..." } }
```

- `[[name]]` goes right before the word an action waits for; `m('name', offset)` in the page returns when that word starts. Names are unique within a beat and are letters, digits and `_` (`[[two_words]]`). A misspelt mark makes the page throw; a mark that matches no spoken word, or one like `[[two words]]` or `[[a-b]]` that would be read aloud, stops the voice script, and `lint.py` names it.
- Respell a word for the voice with `{{shown|spoken}}` (`{{Safety-II|Safety Two}}`, `{{IT|I T}}`, `{{Luria|LOO-ree-uh}}`): the voice reads `spoken`, the captions show `shown`, and `lint.py` compares the page with `shown`. It respells only its own words; a `[[mark]]` or an audio tag goes before the `{{`, and a stray `{{` or `}}` stops the voice script. Both voice scripts read it, and the cache is keyed on the spoken text, so wrapping words the voice already says this way costs nothing. A respelling the captions cannot show (a sentence end inside it) is named in a WARNING.
- Write for the ear: short sentences, one idea each. Say symbols, units and numbers in words ("negative seven halves", "meters per second squared"); the picture shows the symbols. Plain and warm, never childish.
- A wordless beat (a series card, an end card) needs no clip, `timings.js` entry or narration line: `{ dur: 2 }` in its fourth slot ([core/engine.md](engine.md#timing)); `lint.py`, `export.py`, `music.py` and `check.py` take it as silence. A time only the page needs goes in the page, not in `timings.js`, which the next voice run rewrites.

## Voices

- **`tts.py`** (free): `uv run --with edge-tts SKILL/scripts/tts.py <narration.json> site/<book>/chNN/audio/<lang>` writes `<beat>.mp3` and `timings.js` (duration, marks, captions) and caches each finished beat beside the narration file: moving `[[marks]]` reuses the cache, and after a failure the same command resumes. A long chapter can outlast a tool's foreground time limit: run it in the background and wait for it before `lint.py`. The service refuses an old `edge-tts` (HTTP 403 at the handshake); `uv run --with edge-tts` takes the current one.
  - `"engine": "edge"` (default, online) or `"kokoro"` (local, Apache 2.0, English word timings; voices such as `am_michael`, `af_heart`, `bm_george`; `uv run --python 3.12 --with kokoro …`), set at the top of the narration file with `voice` and `rate`. Keep one engine and voice per book (per character in a picture book).
  - Edge's `...MultilingualNeural` voices guess the language sentence by sentence and read a short line ("No zero, no fractions, no negatives.") with a Spanish or Portuguese accent: a book in one language uses a one-language voice of it (`en-US-AndrewNeural`, as the kits do), not the Multilingual voice the reference lesson books were voiced with.
  - Arabic voices, and how to write numbers for them: [rtl.md](rtl.md#voices).
- **`eleven.py`** (ElevenLabs v4 through OpenRouter, paid, an OpenRouter key): the voice the reference films and picture books use. It writes the same clips and `timings.js`; the page cannot tell them apart.
  - Voice and model come from `--voice` and `--model`, else from the narration file's `voice` and `model` (an ElevenLabs voice name such as `george`; the kits' files name an Edge voice).
  - It prints the cost before paying (`--dry` stops there; prices and the shared balance: [core/style.md](style.md#paid-steps)) and caches paid clips keyed on the text without its marks, so a rerun, or a `[[mark]]` moved after a paid run, costs nothing; `--only beat,beat` makes a fresh, paid take of those beats. `--tempo 1.1` (or `"tempo"` in the narration file) speeds the voice, and `--max-pause 0.3` shortens its sentence pauses (0.4 to 1.0 s); `eleven.py --help` says how each holds on a rerun.
  - v4 audio tags such as `[cackles]` are acted, not read, and left out of the captions and of `lint.py`'s comparison. A one-word reaction needs one: a bare "…oh." came out garbled, `[surprised] Oh.` as a person reacting.
  - Its word alignment (local faster-whisper) writes each word's heard time to the `.timings.json` beside the narration, as `tts.py` does, so `mouths.py` and `join.py --words` work on its clips with no Edge correction, and matches Chinese and Japanese character by character. The transcript writes spoken numbers as digits; `eleven.py` matches them back and prints the marks a rerun moved, but check marks on numbers: a missed one lands late (up to 0.75 s).
- **Several voices.** List them under `voices` in the narration file and write each line as `{"speaker": name, "text": …}`; a line without a speaker takes the file's own `voice`, and a speaker missing from `voices` stops the run, naming it. Both scripts do this. Voices need pitches apart (a dog at 113 Hz under a 110 Hz narrator read as the same person).
- **A voice's own treatment** (both scripts): `"af"` beside a speaker's `voice` is an ffmpeg audio filter, or a filter graph with labels, run on each of that speaker's clips (a pitch, a robot, a telephone). `{"martin": {"voice": "will", "af": "asetrate=44100*1.22,aresample=44100,atempo=1/1.22"}}` raised a man's voice into a kid's with the length kept; Edge and Kokoro give 24 kHz, so with `tts.py` it is `asetrate=24000*1.22,aresample=24000,atempo=1/1.22`. It belongs to the take, so a rerun never treats a clip twice and a changed filter costs no new request, and the words come from the untreated clip, so an echo does not move a mark; a filter that changes the length by more than 0.06 s gets a WARNING, since the marks then drift. The scripts' `--help` give the order of steps and where the untreated take is kept.
- Let the user pick a voice by ear from two or three of the book's own lines per candidate voice, voiced with `tts.py` (free) or `eleven.py` (`--dry` quotes it first). When the user is away and the agent cannot listen, choose voices whose pitches lie apart (measure them, as [several voices](#voices) need), record the choice as the agent's own in `words`, and keep the samples for the user. ElevenLabs' preset voices have no old woman; such a part takes a pitch or tempo treatment of another voice, named as such.
- **A placeholder voice** (Edge until a paid voice is ready) is cheap only if every action is timed to a `[[mark]]` or a word's time, never to seconds counted in a clip: the paid take puts every word somewhere else ("I am!" took 1.87 s in Edge and 0.9 s in ElevenLabs).

## Length from words

A length the user asks for becomes a word count before the script is written: minutes × 60 × the pace below, less what the tier adds. A script written to the minute is cheaper to cut on paper than after a paid voice run.

Two figures, kept apart: words a second **of voice** (the clips alone) and **of finished film** (with holds, titles, a wordless opening). Plan a length with the second; check a voice run with the first.

| Book | Voice | Of voice | Of finished film | What makes up the difference |
|---|---|---|---|---|
| Lesson | Edge `en-US-AndrewNeural` (or the Multilingual voice the reference books use) at −4 % | about 2.4 (reference chapters 2.3–2.7) | lower: add the holds and questions | `HOLD` (0.6 s) after each beat, about 15 s per question ([core/publish.md](publish.md#every-book)) |
| Picture book | an ElevenLabs cast | about 2.6 (*The Little Horse* 2.62, *Little Red Riding Hood* 2.64) | lower: add the waits | each scene's `pre`, the holes `join.py` inserts, a listen-and-find stop's wait |
| Documentary | Edge `en-GB-RyanNeural` (the documentary kit's) at −4 % | | about 2.4 (*Tulip Mania*: 475 words ran 3:19 in 18 beats; 445 words at +4 % ran 3:04) | holds and titles, counted in |
| Documentary | an ElevenLabs narrator (`eleven-v4`) at `--tempo 1.1` | 2.5 to 2.9, by voice (*The Pandemic* 2.58, *Madness* 2.52, *Apollo 13* with `roger` 2.92) | about 2.5 (*Apollo 13*: 688 words, a 4:37 MP4) | holds and titles, and here a 10 s wordless opening on a real recording: subtract such a stretch from the minutes before turning them into words |
| Short | an ElevenLabs narrator | the documentary row's figure for that voice and tempo (2.5 to 2.9), about 5 % more with `--max-pause 0.3` (*Apollo 13*'s shorts, `roger` at `--tempo 1.1`: 3.09) | add about 1.4 s a beat | the hold (0.6 s) and the camera's tail (0.8 s in the worked example); a hard limit: [shorts.md](../films/shorts.md#the-order-of-work) |
| Short | Edge `en-US-AndrewNeural` (the shorts kit's) at +4 % | about 3.2 (128 words in 39.6 s in one test) | add about 1.4 s a beat | the same |

Another voice or rate changes the pace: voice a paragraph of the book and divide.

## Levels

`level.py <clips>` brings clips to one loudness under a limiter without moving a word. It is safe to rerun (it never makes a clip worse, and leaves a level clip, or one under 0.4 s, alone), prints its target first (−18 LUFS by default) and gives a WARNING where a clip's sharp peaks hold it back from the target; `level.py --help` has the rest.

| Book | The voice at | How |
|---|---|---|
| Film | −14 LUFS, true peak under −1.5 dBTP | `eleven.py` levels its clips and prints what it delivered (the service alone gives about −23 LUFS, which sank one episode under its music); `--lufs` sets another level, `--no-level` keeps the service's. After `tts.py`, run `level.py --lufs -14 --peak -1.5` |
| Picture book | −18 LUFS, `level.py`'s default | [stories.md](../picture-books/stories.md#sound) |
| Lesson | about −21 LUFS, as Edge gives it | [authoring.md](../lessons/authoring.md#narration) |

A voice's own treatment is applied before the levelling ([Voices](#voices)). A clip changed by hand afterwards is levelled again with its target given, as `eleven.py --no-level` prints it: `level.py` alone means −18, and a film voiced with `--no-level` and levelled that way sat at −18 with nothing saying so until its bed was measured. A line that must sit above the rest gets its own target and stays out of the others' list, so a rerun leaves it alone; `--gain` adds again on every run, so it suits a one-off fix. A film's music is levelled by `music.py cut` ([effects-and-music.md](../films/effects-and-music.md#music)), the exported video as a whole by `export.py` ([core/publish.md](publish.md#video-export)).

## Effects and music

Films and picture books lay effects, beds and music under the voice (`sfx.py`, the engine's `sfx()` and `music()`, `music.py`), with the figures for how far under; a lesson with questions keeps them silent. They are in [films/effects-and-music.md](../films/effects-and-music.md).

## Captions and other languages

- Captions come from the narration and appear as their words are heard; a beat's last caption clears a second after its narration.
- **Short pieces for young readers.** Children of about eight read some 120 words a minute (2 words, about 11 characters a second; the Described and Captioned Media Program's figure for lower-level educational media), so a whole sentence of 70 to 120 characters is gone before they finish it. The engine shows a cue wider than 42 characters (one line, about 3 s of speech; a Chinese, Japanese or Korean character counts two, vowel and direction marks nothing) as short pieces: cut at a comma, semicolon, colon or dash nearest its middle, else, when over by more than a fifth, at the space nearest the middle, else between two Chinese or Japanese characters (where there is no clause mark, between words as `Intl.Segmenter` finds them), never inside an expression (`5 + x = 7`, `س + 3 = 7`) or short brackets (`f(x, y)`); a direction mark at the start of a line (U+200E, U+200F) goes on every piece. Each piece starts at its share of the cue's characters along the cue's time (within about 0.3 s of the word in the reference film), since `timings.js` holds no word times. A listen-and-find character's line is cut the same way. A line with no place to cut (a long web address) shows whole, and the console names it. To steer a cut, put a comma where the line should break; a cut never falls on a no-break space (U+00A0), so join with one what must stay together, a number and its unit, `Apollo 13`, or a figure in groups (330 000 km: with plain spaces one cue was cut into "330" and "000 km"). The width, the place on screen and the cues as a script reads them: [core/engine.md](engine.md#player).
- **Lines in other languages** are spoken by a native voice of their language (Edge has Japanese, Chinese, Korean and more) and subtitled in the book's language: write the beat's `"sub"`, the original and the translation in brackets. The voice script marks such a line (its voice's locale differs from the narration file's language), so the page shows its subtitle even with captions off, as films subtitle foreign dialogue.
