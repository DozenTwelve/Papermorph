# Right-to-left books (Arabic, Hebrew, Persian, Urdu)

What changes in the engine when a book's `<html lang>` is a right-to-left language, and what a chapter writes for it. A left-to-right book needs none of this: English and other left-to-right pages, and the exported `.srt` subtitles, are not changed by anything here.

## The page and the stage

Arabic turns the page right to left (`RTL_LANGUAGES`; Hebrew, Persian and Urdu pages turn too, with the interface still in English until their block is added to `TRANSLATIONS`): cards, captions, help, the cover and the contents read from the right, while the stage, the player bar and mathematics (expressions and answer lines in cards) keep their left-to-right order, as in Arabic school books. So a chapter draws in the same coordinates and ←/→ step the same way in every language; on the stage an `end` anchor is still a text's right end, so an Arabic label that should hang from the right margin takes `anchor: 'end'` there. How a lesson lays out a picture for an Arabic reader is in [lessons/diagrams.md](../lessons/diagrams.md).

## Which way a line reads

Each text on the stage reads in the order of its own first letter (`unicode-bidi: plaintext`): `T(p, 'قانون Newton الأول.')` keeps its words, a Latin name, its numbers and its closing stop in Arabic order in a book of any language, and an English text is unchanged.

In a right-to-left book a text that a Latin word opens is an Arabic line when its Arabic words are at least as many as its Latin ones (`T(p, 'Newton قال ذلك')`, `'DNA هو الحمض النووي'`), while an English sentence quoting one Arabic word, `x = ٣` and `F = ma` stay left to right (digits, Arabic-Indic ones included, decide nothing). `T()` and `stream()` put a right-to-left mark in front of such a text: `rtlText(str)` is the string they set, so compare a text's `textContent` with that once `stream()` has typed it all, and `isRTL(str)` is the same test for a helper of your own that sets type by script (no spacing, no slant) or lays a line out itself.

The count is a guess (`'Sir Isaac Newton عالم إنجليزي.'` has three Latin words to two Arabic, so it stays left to right): begin a line with `‏` to make it right to left, or `‎` to keep it left to right (the mark is the line's very first character, before any quote), and every helper and the exported subtitles follow it.

## Maths inside a line

In a right-to-left page an expression written inside a line keeps its own left-to-right order: on the stage (`T()`, `stream()`, the documentary's `say()`), in a card's text, options, kicker and table columns, in captions and in the chapter title. Left to the browser, `'لو 5 + x = 7'` shows as `x = 7 + 5`, and the options `'x = 10'` and `'10 = x'` look alike.

`ltrMaths(str)` wraps each expression in a left-to-right isolate (the invisible U+2066 … U+2069, so compare a text's `textContent` with `rtlText(str)`): numbers, with a unit (`5 km`, `50%`), and Latin or Greek names joined by signs, one of them `= + × ÷ * < > ≤ ≥ ≠ ^` or `−` (U+2212), with a digit 0–9 or a Latin or Greek letter in it. It leaves as written:

- a run joined only by `-` or `/` (a range of years or pages, a date, `3/4`), so write a subtraction with `−` or with its `=` (`7 − 2`, `7 - 2 = 5`);
- a sum in Arabic-Indic digits alone (`٥ + ٢ = ٧` reads from the right with its sentence);
- one with a one-letter Arabic name across a sign (`س + 3 = 7`, as Arabic algebra reads);
- one touching another word (`obj.x = 5`, a web address);
- one that follows Latin words, which already reads left to right.

Where it guesses wrong, use inline maths (`$m(...)` in a card, `M()` on the stage), which is always left to right.

## Typing, type and answers

Text typed with `stream()` grows away from where it starts, so give an Arabic line `anchor: 'end'` at its right edge: with `start` its left end is the fixed one and the first words slide right as the rest arrives. `stream()` types one letter as the reader sees it at a time (فَ keeps its vowel mark).

Arabic letters join and have no italic, so the engine and the kits set Arabic text without letter spacing or slant and fall back to the system's Arabic faces; give a book's own Arabic headings `letter-spacing: 0` too.

A typed answer may use Arabic-Indic digits: `rat()` reads ٣ as 3 and ٠٫٧٥ as 0.75. The Arabic comma `،`, that keyboard's comma key, groups thousands between groups of three digits (`١،٠٠٠`, `$١،٠٠٠` or `١،٠٠٠٫٥`) and is the decimal sign anywhere else (`١،٥`).

Captions measure an Arabic line by its letters: vowel marks (harakat, shadda) and direction marks do not count toward a caption's length, so a vowelled children's line is cut where the same line without its marks would be ([core/sound.md](sound.md#captions-and-other-languages)).

## Voices

Edge's Saudi voices `ar-SA-HamedNeural` and `ar-SA-ZariyahNeural` speak Arabic (`edge-tts --list-voices` lists other countries'). Their word timings match the text as written, diacritics (إِنَّ), Arabic-Indic digits (٥) and inline maths (x + 3 = 7) included, so `[[marks]]` work as in English, and `؟` ends a caption as `?` does (`؛` ends a clause in `eleven.py`'s cues, as `:` does). `tts.py`'s check for a clip that stops before its text ends compares Arabic words too, without their vowel marks.

Write a number in the spoken text without the Arabic separators, `١٠٠٠` and `١.٥`: Edge's Arabic voices say nothing for `١٬٠٠٠` (and `ar-EG-SalmaNeural` nothing for `١٫٥`) and read `١،٠٠٠` as two numbers, so `tts.py` names each such number in an Arabic voice's beat with how to write it (the warning says "if it is one number": a list, `١٢،٣`, is read as the list it is, so leave it); `{{١٬٠٠٠|١٠٠٠}}` keeps the separator in the captions ([core/sound.md](sound.md#the-narration-file)).
