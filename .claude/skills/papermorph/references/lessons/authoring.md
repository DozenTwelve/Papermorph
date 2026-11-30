# Authoring a chapter

## Shape

Chapters have run 5–18 minutes with 5–40 second beats; a long chapter can hold several parts (each a short title beat, lessons, a quick check and a wrap). Let the content set the length and the number of checks and practice sets, and check the script against the book's `pacing` before voicing it: about 2.4 words a second of narration, plus 0.6 s a beat and about 15 s a question ([core/sound.md](../core/sound.md#length-from-words)), so an eight-minute chapter with ten questions holds about 750 words.

| Beat | Purpose |
| --- | --- |
| `intro` | Title card (unit and chapter number, title, one line of purpose). |
| lesson beats | One idea each, built up in the picture while the narration explains it. |
| `q1`, `q2`, … | A check of already taught content, separated from the next check by a lesson beat. |
| `wrap` | Three or four numbered takeaways. |
| `final1` … | Full-screen practice covering the whole chapter. With several sets, label them like `'Chapter practice · set 1 of 2'` (the engine appends "· question k of n"). |
| `finish` | Score card (`finishCard`): first-try results for quick checks and practice. |

Beat ids are shared by the page (`BEATS`) and the narration file; a beat with `ask` waits for the answers before moving on ([questions.md](questions.md)).

## Beats

List the beats before writing code. For each lesson beat decide what the eye watches and what changes; why that change is true (the animation is the argument); which words trigger which actions (the `[[marks]]`); what text appears, beside the thing it names; and what carries over from the previous beat. Then storyboard the key moments ([diagrams.md](diagrams.md), [scenes.md](scenes.md)).

- **Open on the subject.** When a beat clears the picture, the new topic appears right away; labels and steps follow the words. Short pauses for thought are fine.
- **One new thing at a time**, and **the same colour means the same thing** across the chapter and, where it fits, the book.
- **Teach the chapter's scope**, choosing sections by idea; note any reordering in `chapters/chNN.md`.
- **The opening lead-in** ([core/engine.md](../core/engine.md#timing)): if a beat calls `panel()` (before 0.5 s) and nothing is revealed (faded, scaled or drawn in from nothing) within 0.8 s, `runBeat` moves the opening group (every tween starting within 1.2 s of the first reveal) to start at 0.4 s, so the narration never runs over an empty board. It looks only at reveals, so a beat that shows part of its picture at once still has its first reveals pulled to 0.4 s. `P.lead[beat id]` holds `{ moved, by }`, `?lengths` adds it to the beat's line, and a `console.info` names the beat once (`check.py` shows it). When those words matter, or a camera shows a picture from the first frame, give the beat `{ lead: false }`; when every opening is timed by hand (a documentary), set `CHAPTER.lead = false`. To see where reveals land, put marks on a contact sheet: `strip.py chNN OUT idea:0.4,label,label+0.3,end --sheet storyboard --url http://localhost:8765/<book>/`.

## Narration

The file format, `[[marks]]`, writing for the ear and the voice scripts are in [core/sound.md](../core/sound.md#the-narration-file). A lesson adds:

- Explain why, not only how.
- Question beats get one short line ("Quick check. Find the mean."); the card holds the question ([questions.md](questions.md)).
- A lesson has no music to sit over: Edge gives its clips at about −21 LUFS, within a dB of each other, and the reference lesson books play them as they come. Run `level.py --lufs -21` only on a clip that stands out (a take from another engine, a quiet re-voice) ([core/sound.md](../core/sound.md#levels)).

## Content rules

- Follow the agreed chapter scope and order. Verify the facts, calculations and answers the finished lesson uses; correct or replace source errors and note them in `books/<book>/chapters/chNN.md` for the user.
- Check worked examples as the subject, not only as arithmetic (a push on someone standing on the ground is not the net force).
- Use the notation and rounding in `look.notation` of `style.json`, and record new shared decisions there. Group thousands with a no-break space (U+00A0) or the book's comma: a thin space all but vanishes in bold system fonts (150 000 000 read as 150000000).
