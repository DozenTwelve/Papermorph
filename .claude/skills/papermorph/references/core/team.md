# Making a chapter with a team of models

A coordinator can hand each step of a chapter to a fresh subagent on the model that suits it. Each tier's file says how it splits the work: lessons by step of the chapter loop ([lessons.md](../lessons/lessons.md#team)), picture books by scene ([stories.md](../picture-books/stories.md#team)), films by part of the film or by episode ([films.md](../films/films.md#team)).

Why: one agent doing a whole chapter carries an ever larger context through every call, and long idle waits let that context expire and be written again; that, more than the model's price, makes a chapter expensive. Small workers that start from the files they need and finish quickly cost far less, each on the cheapest model that does its step well: on a physics book, about half as much per minute of narration as one strong agent, at the same quality.

Each step runs on the model and reasoning effort set for it ([core/style.md](style.md#models)); pass both explicitly when you start a worker, as the host's subagent tool or launcher takes them. Where the host reports the model a worker actually got, compare it with the one asked for and tell the user when they differ. Where `models` is silent on a step, use the recommended option's model for it and say which model you picked.

## The coordinator

You read SKILL.md, your tier's file and this one, look at the sheets and the workers' replies, and pass work on. You don't write the chapter, read the page code or read workers' transcripts; keeping your own context small is most of the saving.

- For the pilot the coordinator is the main conversation, since the user sees its sheets and choices; it may build the pilot itself or hand steps to workers. A worker whose output the user must see before the next step (a lesson's storyboard sheet, a picture book's script) stops there and replies with it; the coordinator shows it to the user, then continues the same worker with the user's changes. The narration and first frames made at intake are where the steps start, not something to redo.
- After the pilot a fresh session coordinates best, starting from SKILL.md, the tier's file and `style.json`: a long conversation rereads its whole history at every step, and contact sheets make that history large fast.
- A worker needs little besides this Skill and `style.json` (the user's words, the look, the approved chapters to watch and read, the element library). Its brief adds the chapter, its pages, the step's inputs and outputs, what not to touch, any current user request, the preview URL (one server for everyone) and a reply of a few lines. Start workers in the background and pass work on as soon as a step returns. Workers don't commit; the coordinator registers the chapter.
- Where a step names the previous or approved chapter as its model, a new book's first chapter (or a series' first episode) has none yet: use what the user agreed at intake (the pilot frames or sheet, the storyboard, `style.json`), the Skill's templates and the books on the shelf. The first chapter the user approves becomes the model from then on.
- A brief that only asks a worker to look gets skipped; name the commands to run and ask the reply to say what each showed.
- A shared kit (the episode's helpers, the film's pieces) is read-only for the workers: one that needs more asks the coordinator, so every part gets the fix.
- The chapter must reach the bar of the book's approved chapters, in the same look, so it sits beside them on the shelf as one book.

## Before delivering

Check the reports against each other (an odd claim is worth one look at the file), confirm lint and the tests pass, and deliver the chapter URL with `?review` and the model and effort each step ran on, so the user sees their choice was followed. If the user wants the cost and runs Claude Code, it is in the subagent transcripts (`subagents/agent-<id>.jsonl` under the session's folder in `~/.claude/projects/`: usage per assistant message, each message id counted once) plus your own session's usage.

## Workers in parallel

Several episodes or parts made at once each get their own git worktree, branch and preview port (one server per worker, serving its own worktree's `site/`, and that port in every `--url`). What trips them:

- `books/`, `content/` and `tools/` are git-ignored, so a new worktree has none of them. Before starting a worker, copy into its worktree the private folders its episode needs (`books/<book>/`, `content/<book>/chNN/`; `cp -cR` makes a quick copy-on-write clone on macOS) and write the brief's paths relative to the worktree. A path back into the main checkout, absolute or through a link, lies outside the folder the host lets the worker write in: Claude Code stops the worker on a permission prompt that only the user at that terminal can answer, which stalled two coordinated runs. The worker lists in its reply the ignored files it made or changed; after the merge the coordinator copies those back into the main checkout.
- A shared file every worker appends to (one sources file for six episodes) conflicts at every merge. Give each worker its own (a `SOURCES.tsv` per episode, sizes per episode with `prep.py --art chNN-art.js`), and name what the episodes share at the series level (`found/` pictures every episode may use, named once, before the workers start), joined once after the merge, and keep the shared files read-only for the workers.
- Each worker keeps its own scratch folder (`/tmp/<book>-<worker>/`, or a folder named in its brief): workers sharing one overwrote each other's same-named helper scripts.
- The brief is the only rule book: state each file name and each shared file's rule once, the same in the common brief and in each worker's go (one run named the pictures two ways, and both forbade and invited edits to the sources file).
- Workers that share one paid balance make their pictures before their voice: pictures stop while the balance is under $1.00 and voice does not ([core/style.md](style.md#paid-steps)), so whoever voices first can lock the others out of pictures.
- Under load the machine is measured, not the page ([core/review.md](review.md#smoothness)): a loudness or timing one worker reports under load is worth one more measurement before anyone acts on it.
