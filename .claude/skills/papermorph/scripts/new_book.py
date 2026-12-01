#!/usr/bin/env python3
"""Start a book folder: the engine, the kit's files and the working folders, for one kind of book.

    python3 new_book.py lesson history                 # a textbook: cover and contents, ch01 from the lesson template
    python3 new_book.py picture jokes                  # a picture book: series page, paper kit, scene1, sets.js
    python3 new_book.py picture fox --painted          # with painted.json, painted.py's manifest, for a painted look
    python3 new_book.py documentary film               # a documentary: film.js kit, series page for the credits
    python3 new_book.py shorts short --maps            # upright shorts, here with the map kit (documentaries take --maps too)
    python3 new_book.py lesson motion --clay           # any kind but scroll and explore: plus the clay kit (Blender pictures)
    python3 new_book.py scroll story                   # a scroll page: scroll.js kit and a four-step sample, no engine
    python3 new_book.py explore italy                  # an explorable map: the explore kit and its sample (no engine, no chapters)
    python3 new_book.py lesson stats --chapter 9 --lang ja --root ~/work
    python3 new_book.py --selftest                     # files the user wrote first are kept (no engine needed)

Run it from the folder that holds site/, books/, content/ and tools/ (or pass --root). It refuses a book that
already has a site/<book>/ folder, so it never overwrites work; resume an existing book from its own files.
When a step fails (engine.py without network or a local engine/), the new site/<book>/ is removed, so a rerun works.
The engine comes from engine.py (the repository's engine/ when at hand, else the latest compatible release).
The slug names the folders and the address, so it is lower-case letters, digits and hyphens (a "../x" or "My Book" stops,
with a slug to use). --chapter N starts at chapter N (CHAPTER.number N, no next yet); a further chapter of a book that
exists is a copy of its last chapter's folder with CHAPTER changed (references/core/publish.md).
It copies and creates files only; the voice, effects and baking steps it prints come next (a picture book's sound
steps also go into tools/<book>/audio.sh, this skill's folder filled in). It also copies the tier's
style.json template into books/<book>/, the file the style conversation fills (core/style.md). A file already in books/,
content/ (a narration file written before the folder, a style.json) is kept, and the output names it.
An explorable map (explore) is one page, site/<book>/index.html, on its own player (lib/explore.js), not the engine: no
engine.py, no chapter folder; its narration file is content/<book>/narration.<lang>.json, which explore.py fills from
the page's cards. A picture book's or a documentary's series page shows img/cover.webp, which no step makes on its own: the output
says how (a shot.py still).
"""
import argparse, json, re, shlex, shutil, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
T = HERE.parent / 'assets' / 'templates'
PB, DK, SK, MK, SC, EK = T / 'picture-book', T / 'documentary', T / 'shorts', T / 'maps', T / 'scroll', T / 'explore'


# Languages written right to left: their pages say dir="rtl" from the first paint (the engine would set it after loading,
# a scroll or explore page has no engine to do it). The engine keeps the stage and the player bar left to right.
RTL = {'ar', 'he', 'fa', 'ur'}
# A one-language Edge voice for the book's language, written into the narration file and style.json in place of the
# kit's English one (core/sound.md, Voices); a language not listed keeps the English voice, and the output says so.
VOICES = {'ar': 'ar-SA-HamedNeural', 'ru': 'ru-RU-DmitryNeural', 'zh': 'zh-CN-YunxiNeural', 'ja': 'ja-JP-KeitaNeural',
          'de': 'de-DE-ConradNeural', 'fr': 'fr-FR-HenriNeural', 'es': 'es-ES-AlvaroNeural'}


def base(lang: str) -> str:
    return lang.lower().split('-')[0]


def with_lang(html: str, lang: str) -> str:
    """The kit's <html lang="en"> as the book's language, with dir="rtl" for a right-to-left one."""
    return html.replace('lang="en"', f'lang="{lang}"' + (' dir="rtl"' if base(lang) in RTL else ''))


def set_voice(narration: Path, style: Path, lang: str, fresh_style: bool):
    """The book's language in the narration file (its voice) and in a style.json just copied (language and voice)."""
    voice = VOICES.get(base(lang))
    n = json.loads(narration.read_text(encoding='utf-8'))
    if voice and n.get('engine', 'edge') == 'edge':
        n['voice'] = voice
        narration.write_text(json.dumps(n, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    else:
        print(f"note: {narration.name} keeps the kit's English voice {n.get('voice')!r}: choose a {lang} voice "
              f"(edge-tts --list-voices) before tts.py", file=sys.stderr)
    if n.get('voices'):   # the characters' own voices (a picture book's kid and dad): no list here casts those
        cast = ', '.join(f"{who} {v.get('voice')!r}" for who, v in n['voices'].items())
        print(f"note: {narration.name} 'voices' are still the kit's English ones ({cast}): give each "
              f"character a voice in the book's language ({lang}; edge-tts --list-voices) before tts.py", file=sys.stderr)
    style_language(style, lang, fresh_style)


def style_language(style: Path, lang: str, fresh_style: bool):
    """The book's language and its voice (when VOICES has one and the kit's style.json names one) in a style.json
    just copied; a style.json the book already had is left as it is."""
    voice = VOICES.get(base(lang))
    if fresh_style:
        s = re.sub(r'("language":\s*)"en"', rf'\1"{lang}"', style.read_text(encoding='utf-8'), count=1)
        if voice:
            s = re.sub(r'("voice":\s*\{[^}]*?"voice":\s*)"[^"]*"', rf'\1"{voice}"', s, count=1)
        style.write_text(s, encoding='utf-8')


def copy(src: Path, dst: Path):
    dst.parent.mkdir(parents=True, exist_ok=True)
    if src.is_dir():
        shutil.copytree(src, dst, dirs_exist_ok=True)
    else:
        shutil.copy2(src, dst)


def keep_or_copy(src: Path, dst: Path) -> bool:
    """A kit file into books/, content/ or tools/, where the user may already have written one (a script written before
    the folder): an existing file is kept, and said so. True when it copied."""
    if dst.exists():
        print(f'kept {dst} (already there): the kit\'s {src.name} was not copied over it', file=sys.stderr)
        return False
    copy(src, dst)
    if dst.name == 'style.json':   # the kit's slug is an example's (madness, jokes): this book's is its folder's name
        dst.write_text(re.sub(r'("slug":\s*)"[^"]*"', lambda m: f'{m[1]}"{dst.parent.name}"', dst.read_text(encoding='utf-8'), count=1), encoding='utf-8')
    return True


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('kind', choices=['lesson', 'picture', 'documentary', 'shorts', 'scroll', 'explore'])
    ap.add_argument('book', help='the book slug, e.g. history')
    ap.add_argument('--chapter', type=int, default=1, help='the pilot chapter number (default 1)')
    ap.add_argument('--lang', default='en', help="the book's language code (default en): it names the narration file, the audio folder, <html lang> (with dir=\"rtl\" for ar, he, fa, ur) and CHAPTER.language, and picks an Edge voice of that language where one is listed in VOICES; the template's text stays English until translated")
    ap.add_argument('--maps', action='store_true', help='add the map kit (documentaries and shorts)')
    ap.add_argument('--painted', action='store_true', help="a picture book with a painted look: add painted.json, painted.py's manifest")
    ap.add_argument('--clay', action='store_true', help='add the clay kit: lib/clay.js, and books/<book>/art/clay/scene.py to render in Blender (references/core/clay.md)')
    ap.add_argument('--root', default='.', help='folder holding site/, books/, content/, tools/ (default .)')
    a = ap.parse_args()
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]*', a.book):   # it names folders and URLs: "../x" would land outside site/
        fix = re.sub(r'[^a-z0-9]+', '-', a.book.lower()).strip('-') or 'my-book'
        sys.exit(f'{a.book!r}: a slug is lower-case letters, digits and hyphens, as it names the folders and the '
                 f'address (/{fix}/): try {fix}')
    if a.chapter < 1: sys.exit(f'--chapter {a.chapter}: chapters count from 1')

    root = Path(a.root).expanduser().resolve()
    ch = f'ch{a.chapter:02d}'
    site, work, content = root / 'site' / a.book, root / 'books' / a.book, root / 'content' / a.book / ch
    if a.kind == 'explore':   # one page, no chapters
        content = root / 'content' / a.book
    if site.exists():
        sys.exit(f'{site} exists: resume from its own files, or choose another slug')
    if a.maps and a.kind not in ('documentary', 'shorts'):
        sys.exit('--maps is for documentaries and shorts')
    if a.painted and a.kind != 'picture':
        sys.exit('--painted is for picture books')
    if a.clay and a.kind in ('scroll', 'explore'):
        sys.exit('--clay is for the kinds on the engine (lesson, picture, documentary, shorts)')
    try:
        if a.kind == 'scroll': start_scroll(a, root, site, work)
        else: (explore if a.kind == 'explore' else start)(a, root, ch, site, work, content)
    except BaseException:
        shutil.rmtree(site, ignore_errors=True)   # a half-made site/<book>/ would block the rerun
        raise


def start(a, root, ch, site, work, content):
    for d in (site / 'lib', site / 'img', site / ch, content, root / 'tools' / a.book):
        d.mkdir(parents=True, exist_ok=True)
    # engine.py first: it refuses a lib/ that already holds files but no engine
    if subprocess.run([sys.executable, str(HERE / 'engine.py'), str(site)]).returncode:
        sys.exit(f'engine.py failed; {site} removed, rerun once the engine is reachable')
    narration = content / f'narration.{a.lang}.json'
    style = work / 'style.json'   # the tier's template, the start of the style conversation (core/style.md)
    fresh_style = keep_or_copy({'lesson': T, 'picture': PB, 'documentary': DK, 'shorts': SK}[a.kind] / 'style.json', style)
    fresh_narration = True

    if a.kind == 'lesson':
        for d in ('chapters', 'images/inbox'):
            (work / d).mkdir(parents=True, exist_ok=True)
        copy(T / 'book.html', site / 'index.html')
        copy(T / 'unit-art.js', site / 'unit-art.js')
        copy(T / 'chapter.html', site / ch / 'index.html')
        fresh_narration = keep_or_copy(T / 'narration.en.json', narration)
    elif a.kind == 'picture':
        for d in (site / 'img' / 'puppets', work / 'art', site / ch / 'audio' / 'sfx'):
            d.mkdir(parents=True, exist_ok=True)
        copy(PB / 'series.html', site / 'index.html')
        for f in (PB / 'lib').glob('*.js'):
            copy(f, site / 'lib' / f.name)
        copy(PB / 'chapter.html', site / ch / 'index.html')
        copy(PB / 'scene1.js', site / ch / 'scene1.js')
        keep_or_copy(PB / 'sets.js', work / 'art' / 'sets.js')
        if a.painted:   # painted.py's manifest: only a painted look places generated pictures
            keep_or_copy(PB / 'painted.json', work / 'art' / 'painted.json')
        fresh_narration = keep_or_copy(PB / 'narration.en.json', narration)
        (site / 'img' / 'puppets' / 'baked.js').write_text('window.BAKED = {};\n')   # until bake_puppets.py runs
    else:
        (work / 'art' / ('found' if a.kind == 'documentary' else '')).mkdir(parents=True, exist_ok=True)
        (work / 'music').mkdir(exist_ok=True)   # the recordings and their music/SOURCES.tsv (films.md, The folder)
        kit = DK if a.kind == 'documentary' else SK
        copy(kit / 'lib', site / 'lib')   # over engine.py's lib/, its book.css replacing the default
        if a.kind == 'shorts':
            copy(DK / 'lib' / 'fonts.css', site / 'lib' / 'fonts.css')
            copy(DK / 'lib' / 'fonts', site / 'lib' / 'fonts')
            (site / ch / 'audio' / 'sfx').mkdir(parents=True, exist_ok=True)
        else:
            copy(PB / 'series.html', site / 'index.html')   # a single film is a series of one
            if subprocess.run([sys.executable, str(HERE / 'commons.py'), 'credits', str(site / 'index.html')], stdout=subprocess.DEVNULL).returncode:
                sys.exit('commons.py credits could not add the credits section to the series page')
        copy(kit / 'chapter.html', site / ch / 'index.html')
        fresh_narration = keep_or_copy(kit / 'narration.en.json', narration)
        (site / 'img' / 'art.js').write_text('window.ART = {};\n')   # prep.py fills it
        if a.maps:
            for f in (MK / 'lib').glob('*.js'):
                copy(f, site / 'lib' / f.name)

    if a.clay:   # the page-side loader, and a scene that finds this kit wherever the Skill is installed
        copy(T / 'clay' / 'lib' / 'clay.js', site / 'lib' / 'clay.js')
        (work / 'art' / 'clay').mkdir(parents=True, exist_ok=True)
        scene, dst = (T / 'clay' / 'scene.py').read_text(encoding='utf-8'), work / 'art' / 'clay' / 'scene.py'
        if dst.exists():
            print(f'kept {dst} (already there): the kit\'s scene.py was not copied over it', file=sys.stderr)
        else:
            dst.write_text(scene.replace("KIT = ''", f'KIT = {str(HERE)!r}', 1), encoding='utf-8')

    if fresh_style:   # the kit's sample slug ("madness", "jokes") is this book's
        style.write_text(re.sub(r'("slug":\s*)"[^"]*"', rf'\1"{a.book}"', style.read_text(encoding='utf-8'), count=1), encoding='utf-8')
    if a.chapter != 1:   # the template is chapter 1, and a short's points on to ch02: this one has no next yet
        page = site / ch / 'index.html'
        page.write_text(re.sub(r"(const CHAPTER = \{ number: )1,", rf"\g<1>{a.chapter},", page.read_text(encoding='utf-8'), count=1)
                        .replace(", next: '../ch02/' }", " }", 1), encoding='utf-8')
    if a.lang != 'en':   # the pages name the book's language: <html lang>, CHAPTER.language and the audio/<lang>/ paths
        for f in (site / 'index.html', *(site / ch).glob('*.*')):
            if f.is_file() and f.suffix in ('.html', '.js'):
                s = f.read_text(encoding='utf-8')
                f.write_text(with_lang(s, a.lang).replace("language: 'en'", f"language: '{a.lang}'")
                             .replace('audio/en/', f'audio/{a.lang}/'), encoding='utf-8')
        if fresh_narration:
            set_voice(narration, style, a.lang, fresh_style)
        else:   # the book's own narration file: its voice stands
            style_language(style, a.lang, fresh_style)

    q = lambda p: shlex.quote(str(p.relative_to(root) if p.is_relative_to(root) else p))   # a path with spaces still pastes
    S, A = q(HERE), site / ch / 'audio' / a.lang
    print(f'\n{a.kind} book started: {q(site)}/ (pilot {ch}), style.json template in {q(style)}; next:')
    print(f'  uv run --with edge-tts python3 {S}/tts.py {q(narration)} {q(A)}')
    if a.kind == 'picture':
        sh = root / 'tools' / a.book / 'audio.sh'
        if keep_or_write(sh, audio_sh(root, a.book, ch, a.lang)):
            sh.chmod(0o755)
        print(f'  sh {q(sh)}   # the sample\'s whole sound: tts.py, level.py, mouths.py, join.py, sfx.py; '
              'put the episode\'s scenes in its join.py line')
        print('  then bake_sets.py, the scenes, bake_puppets.py (references/picture-books/stories.md)')
    if a.kind == 'shorts':
        print(f'  uv run --with numpy python3 {S}/sfx.py {q(site / ch / "audio" / "sfx")} whoosh bang tick thud')
    if a.clay:
        print(f'  blender --background --factory-startup --python-exit-code 1 --python {q(work / "art" / "clay" / "scene.py")} -- --draft   # look at the PNGs, then again without --draft')
        print(f'  the chapter loads ../img/clay/clay.js and ../lib/clay.js after engine.js ({q(T / "clay" / "example.html")} shows a beat)')
    if a.maps:
        print(f'  python3 {S}/geo.py {q(site / "img")}   # the paper map\'s data; add --regions, --detail as the film needs')
        print(f'  uv run --with pillow python3 {S}/geo.py {q(site / "img")} --globe {q(site / "lib")}   # only if a beat uses the globe')
        print('  then take the comment marks off the map lines in the chapter page')
    print(f'  python3 {S}/serve.py 8765 site   # then open http://localhost:8765/{a.book}/{ch}/')
    if a.kind == 'documentary':
        print(f'  after each download, the series page\'s credits: python3 {S}/commons.py credits {q(site / "index.html")} '
              f'{q(work / "art" / "found" / "SOURCES.tsv")} {q(work / "music" / "SOURCES.tsv")}')
    if a.kind in ('picture', 'documentary'):   # the series page's header picture: no step makes it on its own
        print(f'  later, the series page\'s img/cover.webp (its <img> is commented out until it exists): uv run --with playwright --with pillow '
              f'python {S}/shot.py {ch} --out {q(work / "review" / "stills")} BEAT:SECONDS --webp 1400 --name cover '
              f'--url http://localhost:8765/{a.book}/, copied to {q(site / "img")}/')



def keep_or_write(dst: Path, text: str) -> bool:
    """keep_or_copy for a file written here, not copied."""
    if dst.exists():
        print(f'kept {dst} (already there): not written over', file=sys.stderr)
        return False
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(text, encoding='utf-8')
    return True


def audio_sh(root, book, ch, lang):
    """A picture book's sound commands (stories.md, The book folder), with this skill's folder filled in."""
    q = lambda x: shlex.quote(str(x))
    return f"""#!/bin/sh
# The sound of {book} {ch}, from the narration file: rerun it after any change to the narration (stories.md, Sound).
# As written it voices the kit's sample episode; put this episode's scenes and clips in the join.py line.
set -e
SKILL={q(HERE.parent)}
cd {q(root)}
BOOK={q(book)}; A="site/$BOOK/{ch}/audio/{lang}"; N="content/$BOOK/{ch}/narration.{lang}.json"
uv run --with edge-tts python "$SKILL/scripts/tts.py" "$N" "$A"
python3 "$SKILL/scripts/level.py" "$A"/*.mp3
python3 "$SKILL/scripts/mouths.py" "$N" "$A"
python3 "$SKILL/scripts/join.py" "$A" scene1=s01,s02,s02b,s03 --words "$N"
uv run --with numpy python "$SKILL/scripts/sfx.py" "site/$BOOK/{ch}/audio/sfx" knock chime room   # the sample's knock, the find stop's chime, the room-tone bed
"""


def start_scroll(a, root, site, work):
    """A scroll page lives outside the engine: no engine.py, no chapters, no narration (references/films/scroll.md)."""
    if a.chapter != 1:
        print('--chapter is ignored: a scroll page is one page, not chapters', file=sys.stderr)
    for f in ('index.html', 'story.js', 'lib', 'img'):
        copy(SC / f, site / f)
    copy(DK / 'lib' / 'fonts.css', site / 'lib' / 'fonts.css')
    copy(DK / 'lib' / 'fonts', site / 'lib' / 'fonts')
    fresh_style = keep_or_copy(SC / 'style.json', work / 'style.json')
    if a.lang != 'en':
        style_language(work / 'style.json', a.lang, fresh_style)   # its language only: a scroll page has no voice
        f = site / 'index.html'
        f.write_text(with_lang(f.read_text(encoding='utf-8'), a.lang), encoding='utf-8')
    q = lambda p: shlex.quote(str(p.relative_to(root) if p.is_relative_to(root) else p))
    S = q(HERE)
    print(f'\nscroll page started: {q(site)}/ (the four-step sample: index.html, story.js), style.json template in '
          f'{q(work / "style.json")}; next:')
    print(f'  python3 {S}/serve.py 8765 site   # then open http://localhost:8765/{a.book}/')
    print(f'  uv run --with playwright python3 {q(SC / "e2e.py")} http://localhost:8765/{a.book}/ '
          f'--out {q(work / "review" / "scroll")}')
    print(f'  your own map data, over the sample\'s img/geo-lite.js: python3 {S}/geo.py {q(site / "img")} [--regions ...] [--cities ...]')
    print(f'  no world map in the story: delete {q(site / "img" / "geo-lite.js")} (75 KB) and its <script> in index.html once the sample\'s map scenes are gone')


def explore(a, root, ch, site, work, content):
    """An explorable map: the kit's page, its player and the sample's data, copied whole; it runs before any voice step."""
    for d in (content, work / 'review', root / 'tools' / a.book):
        d.mkdir(parents=True, exist_ok=True)
    shutil.copytree(EK, site, ignore=shutil.ignore_patterns('style.json'))
    fresh_style = keep_or_copy(EK / 'style.json', work / 'style.json')
    nar_file, voice = content / f'narration.{a.lang}.json', VOICES.get(base(a.lang))
    if a.lang != 'en':
        style_language(work / 'style.json', a.lang, fresh_style)
        if nar_file.exists():
            pass   # the book's own choice stands
        elif voice:   # explore.py narration fills in the beats and keeps these keys
            nar_file.write_text(json.dumps({'engine': 'edge', 'voice': voice, 'rate': '-4%'}, indent=2) + '\n', encoding='utf-8')
        else:
            print(f"note: explore.py narration will start {nar_file.name} with the English voice: choose a {a.lang} "
                  f"voice (edge-tts --list-voices) and write it there before tts.py", file=sys.stderr)
    audio = site / 'audio' / a.lang
    audio.mkdir(parents=True, exist_ok=True)
    (audio / 'timings.js').write_text('window.TIMINGS = {};\n')   # until tts.py or eleven.py writes the clips: cards hold a reading time
    page = site / 'index.html'
    s = page.read_text(encoding='utf-8')
    page.write_text(with_lang(s, a.lang).replace('audio/en/', f'audio/{a.lang}/'), encoding='utf-8')
    q = lambda p: shlex.quote(str(p.relative_to(root) if p.is_relative_to(root) else p))
    S, url, nar = q(HERE), f'http://localhost:8765/{a.book}/', content / f'narration.{a.lang}.json'
    print(f'\nexplore page started: {q(site)}/ (the sample, Italy 1859-1861: replace its data), style.json template in {q(work / "style.json")}; next:')
    print(f'  python3 {S}/serve.py 8765 site   # then open {url}')
    print(f'  python3 {S}/topo.py {q(site / "data" / "map.topo.json")} --iso ... --bbox ... --keep ... --cone ...   # the book\'s own map')
    print(f'  uv run --with playwright python {S}/explore.py narration {url} {q(nar)}')
    print(f'  uv run --with edge-tts python3 {S}/tts.py {q(nar)} {q(audio)}')
    print(f'  uv run --with playwright python {S}/explore.py check {url}   # then shots and perf (references/explore/explore.md)')


def selftest():
    """A script and a style.json written before the folder survive new_book.py, for every kind (film #5: a documentary's
    narration file was once replaced by the kit's sample). The engine step is stubbed: this checks the copying only."""
    import tempfile, types
    real_run = subprocess.run
    # the engine step stubbed; commons.py credits (a documentary's credits section) runs for real
    subprocess.run = lambda *a, **k: real_run(*a, **k) if str(a[0][1]).endswith('commons.py') else types.SimpleNamespace(returncode=0)
    try:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for kind in ('lesson', 'picture', 'documentary', 'shorts', 'scroll', 'explore'):
                book, mine = f'b-{kind}', '{"mine": true}\n'
                nar = root / 'content' / book / ('' if kind == 'explore' else 'ch01') / 'narration.ja.json'
                own = [root / 'books' / book / 'style.json']
                own += [] if kind == 'scroll' else [nar]
                for f in own:
                    f.parent.mkdir(parents=True, exist_ok=True)
                    f.write_text(mine)
                sys.argv = ['new_book.py', kind, book, '--lang', 'ja', '--root', tmp]
                main()
                for f in own:
                    assert f.read_text() == mine, f'{kind}: {f} was overwritten'
                assert (root / 'site' / book).is_dir(), kind
            # a slug that would leave site/ stops; --chapter N numbers the page and points nowhere yet; a picture book's audio.sh
            for bad in ('../evil', 'Bad Slug'):
                sys.argv = ['new_book.py', 'lesson', bad, '--root', tmp]
                try: main(); raise AssertionError(f'{bad!r} was taken as a slug')
                except SystemExit as e: assert 'a slug is' in str(e), e
            assert not (root / 'evil').exists()
            sys.argv = ['new_book.py', 'shorts', 'b-two', '--chapter', '2', '--root', tmp]; main()
            page = (root / 'site' / 'b-two' / 'ch02' / 'index.html').read_text()
            assert 'number: 2,' in page and "next: '../ch02/'" not in page, 'ch02 kept the template\'s number or next'
            assert '"slug": "b-two"' in (root / 'books' / 'b-two' / 'style.json').read_text(), 'the kit\'s slug stayed'
            series = (root / 'site' / 'b-documentary' / 'index.html').read_text()
            assert '<section class="credits"' in series and '<!-- /credits lists -->' in series, 'the documentary\'s series page has no credits section'
            sh = (root / 'tools' / 'b-picture' / 'audio.sh').read_text()
            assert f'SKILL={shlex.quote(str(HERE.parent))}' in sh and 'narration.ja.json' in sh and 'audio/ja"' in sh, sh
    finally:
        subprocess.run = real_run
    print('new_book selftest: ok (a narration file and style.json already there are kept, every kind; bad slugs stop; '
          '--chapter N; audio.sh; a documentary\'s credits section)')


if __name__ == '__main__':
    selftest() if sys.argv[1:] == ['--selftest'] else main()
