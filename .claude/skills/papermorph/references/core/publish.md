# The book folder, preview and export

The book is static: HTML, JS, CSS, MP3, with no build step, backend, database or accounts; reading progress lives in the browser (`localStorage`). The runnable output is `site/<book>/`; source material and production notes stay outside it.

## Start a book folder

Once per new slug, from the folder that holds `site/`, `books/`, `content/` and `tools/`:

```sh
python3 SKILL/scripts/new_book.py lesson|picture|documentary|shorts <book> [--chapter N] [--lang xx] [--maps] [--painted] [--clay]
```

`--clay` adds the optional Blender scene and page loader for any of these four kinds; the tier's page stays its starting skeleton. Follow [clay.md](clay.md#start-a-clay-chapter) to render and integrate the example.

`scroll` and `explore` start the two pages that run without the engine (a scroll story, a map you explore); their own files say what they copy: [films/scroll.md](../films/scroll.md), [explore/explore.md](../explore/explore.md). The rest of this section is about the engine's tiers.

It runs `engine.py` into `site/<book>/lib/` (the engine, plus `lib/book.css` for this book's settings), copies the tier's kit and templates (chapter page, cover or series page, sample narration, a picture book's paper kit and `sets.js`, a film's `film.js` or `shorts.js`, with `--maps` the map kit, with `--painted` a picture book's `painted.json`), copies the tier's `style.json` template into `books/<book>/`, makes the working folders and prints the next commands, among them the `shot.py` still that becomes a series page's `img/cover.webp`. The slug is lower-case letters, digits and hyphens (it names the folders and the address); the script stops on any other and suggests one. It refuses a slug whose `site/<book>/` exists; resume an existing book from its own files: the next chapter is a copy of the last chapter's folder with its `CHAPTER` changed (`number`, `title`, and the previous chapter's `next` pointed at it), its own narration file in `content/<book>/chNN/`. `--chapter N` starts a new book at chapter N, numbered so and with no `next` yet. A file already in `books/` or `content/` is kept and named in the output: a narration file written at the script stop, before the folder, survives it, and so does a `style.json` from the style conversation. Each tier's file says what comes next.

## Every book

- Use the agreed primary language: the narration source is `narration.<lang>.json`, the chapter loads `audio/<lang>/timings.js`, and `CHAPTER.language` matches (default `en`; it picks the audio folder). Set the same `<html lang>` in `index.html` and every chapter: the player and the contents page take their interface text from it (English, Russian, Chinese, Japanese and Arabic are built in, Arabic right to left as [engine.md](engine.md) describes; other languages fall back to English until a block is added to the engine's `TRANSLATIONS`). `new_book.py --lang` writes the language into the pages it copies, with `dir="rtl"` for Arabic, Hebrew, Persian and Urdu so a page opens right to left, and puts an Edge voice of that language (its `VOICES` list) into the narration file and a new `style.json` (for an explore page, into the narration file that `explore.py narration` then fills; a scroll page has no voice, so only its language); a language not in the list keeps the kit's English voice, and so do a picture book's character `voices`: the script names each one it left in English, to be recast before `tts.py`. Take `voice` and `rate` from `style.json`, and translate the template's visible text (titles, lede, prompts) before the pilot.
- A chapter's minutes appear on its title screen (`CHAPTER.minutes`), its contents card and any series card, the same number in each: the length of its audio (the `dur`s in `timings.js`) plus about 15 s per question (each entry of a `quiz()`, however many rows it has), rounded to whole minutes and never below 1. No script works it out: add the `dur`s and count the entries (309 s of voice and 10 entries make 7.7, so 8).
- Each book has its own engine copy, kept in step by `engine.py` ([core/engine.md](engine.md)). The engine and the cover or series page take the progress key from the book's URL folder ([core/engine.md](engine.md#player)), so moving a book resets its readers' progress unless `--progress-key` is set in `lib/book.css`.
- A chapter returns to its book's index; the book opens directly at `/<book>/` and needs no parent index page. Every chapter but the last sets `CHAPTER.next` to the next one.

## Local preview and delivery

Audio playback needs HTTP:

```sh
python3 SKILL/scripts/serve.py 8765 site   # no-store, so edits are never hidden by the browser cache
```

Open `http://localhost:8765/<book>/`. Confirm the index opens its chapters, chapters return to it, and any reference links open their works. Deliver `site/<book>/` (HTML, scripts, styles, audio) with the preview command and entry URL, the available chapter count and unresolved issues; source PDFs, extracted pages, narration drafts and development environments are not part of it. Putting a book on a bookshelf and hosting it are separate tasks.

## Languages

Write narration and on-screen text in one language first. A second language comes after the book is done and approved: keep beat and question ids stable, add `narration.<lang>.json` and audio per language, and agree with the user how switching behaves mid-chapter before building it.

## Video export

```sh
uv run --with playwright --with numpy SKILL/scripts/export.py chNN --url http://localhost:8765/<book>/ --out OUT
```

It renders the beats to `OUT/chNN.mp4` (1080p, or 1080 × 1920 on the upright stage; 30 fps) plus `OUT/chNN.srt` to upload with it (a line whose first letter is Arabic or Hebrew starts with a right-to-left mark, U+200F, so a player that sets subtitles left to right still shows it in order). Frames come from seeking the beat clock and the sound is mixed by the page's own rules (each beat's `pre`, effects and music), so the video matches the page.

- A lesson's question beats are left out and its video ends on a 4 s card pointing to the interactive lesson; `--link <chapter URL>` puts the lesson's address on it. A picture book or a film ends on its own last scene: `--link` would add a 4 s card with the title and the link after it, which a film does not want. In a film with `CHAPTER.film` they stay: each holds its picture for the beat's `hold` s with the music up at 70 %, as the page plays it while waiting, then the next beat plays as if the reader had acted ([documentary.md](../films/documentary.md#interactive-moments)).
- **`video`** in a beat's fourth slot is read only by `export.py`. `video: false` leaves the beat out; `video: S` ends it S s into its clock, its sound and captions cut there, with no wait. A game that only works on the page goes out this way: *The Little Horse* leaves its river stop out (`video: false`) and keeps the first line of its mill stop, "brought the wheat to the mill.", with `video: PRE8 + 3.6`. The run names the beats it left out and warns about a `findWords` stop that has no `video`, and a film that skips beats gets no "the questions are in the interactive lesson" card.
- **Loudness.** The sound is levelled to `--lufs` integrated (default −16, which video sites and phones play without turning it up much; YouTube plays louder uploads at −14) with its true peak under −1.5 dBTP, by a gain and a limiter as `level.py` levels a clip. The run prints the mix's loudness as the page plays it, after levelling, and of the finished MP4: *The Little Horse*'s first scene measures −19.9 LUFS as mixed and −16.1 LUFS, −1.7 dBTP in the MP4. `--lufs off` keeps the page's mix, turned down as a whole only if it would clip.
- The mix is read from the engine's own lists (`sfx()`, `music()`, `window.MUSIC_OFF`, `MUSIC_UP_IN_PRE`, `MUSIC_UP`, `MUSIC_LEVELS`). A page with a sound player of its own (an older book's `const SFX`, `BGM` or `function sfx`) hides that sound from the engine; the run names each such global and says its sound is not in the video.
- **Captions burned in.** `--captions` draws the page's own captions into the frames, as a reader with captions on sees them (the book's font, box and place, a foreign line's subtitle too); the `.srt` is still written. It needs no ffmpeg subtitle filter, which many builds lack (Homebrew's ffmpeg 9 has neither `subtitles` nor `drawtext`).
- **Stems.** `--stems` also writes `OUT/chNN.voice.wav`, `.effects.wav` and `.music.wav`, each as the page plays it, before the mix is levelled: to measure a bed against a line in an audio tool, or to hand the sound to an editor. The figures to reach are in [core/sound.md](sound.md#sound-effects), and `music.py mix` checks them on the page.
- `--to BEAT` stops after that beat, for a quick look at the opening scenes (the beats before it stay in, so the music stands where the film has it). Odd sizes are cut to even ones (an upright `--height 720` gives 404 × 720). The video is written beside the old one and renamed when done, so a failed run leaves an earlier `chNN.mp4` alone.
- Frames are shot by `--jobs` browsers at once (default half the CPU threads, at most 8) on the GPU where there is one, and encoded on the first hardware H.264 encoder that works, else libx264; the run prints which. The video is limited-range BT.709 H.264, tagged so (the frames are full-range JPEGs; a full-range MP4 played too bright in browsers, its paper ground off the page's), so a still from it matches the page. An 82 s upright short took 45 s on a 20-thread PC with an NVIDIA card, 1 min 22 s there with no GPU and libx264, and 3 min with one browser; `--height 720 --fps 10` makes a quick check copy. A step that takes over `--timeout` s (default 120) stops the run and names the beat and frame; on a busy machine give it longer or use fewer `--jobs`.
- Video files are large (tens of megabytes for a 1080p episode, more than a static host such as Cloudflare Pages takes per file): upload them to the video site, not into `site/`.
