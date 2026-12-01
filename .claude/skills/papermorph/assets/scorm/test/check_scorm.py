#!/usr/bin/env python3
"""End-to-end check of a SCORM package in the mock LMS, in a headless browser.

    uv run --with playwright SKILL/assets/scorm/test/check_scorm.py dist/<book>-scorm2004.zip
    uv run --with playwright SKILL/assets/scorm/test/check_scorm.py dist/<book>-scorm12.zip
    uv run --with playwright SKILL/assets/scorm/test/check_scorm.py --selftest   # a new lesson book, both versions

No server is needed: the check answers every request itself from the zip and mock-lms.html, and, as many LMS file
servers do, returns 404 for folder URLs. It checks that the session opens, that a chapter card opens its lesson
(folder links rewritten), that reaching the finish card reports the chapter to the LMS, and that a reload with
the book's localStorage cleared resumes with the chapter's checkmark. No files are generated. When the browser tab
crashes, the check says which step it was on.

--selftest starts a lesson book with new_book.py in a temporary folder (with the repository's engine/ when run from
inside the repository), gives its beats silent timings in place of a voice, packages it with scorm.py as 2004 and as
1.2 and checks both packages.
"""
import asyncio
import json
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from urllib.parse import urlparse, unquote

from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
SCRIPTS = HERE.parents[2] / "scripts"
ORIGIN = "http://lms.papermorph.test"


class Crashed(Exception):
    pass


async def main(zpath):
    z = zipfile.ZipFile(zpath)
    names = set(z.namelist())
    version = "1.2" if "adlcp_rootv1p2" in z.read("imsmanifest.xml").decode() else "2004"
    cfg = json.loads(z.read("launch.html").decode().split("PAPERMORPH_SCORM_CONFIG = ", 1)[1].split(";\n", 1)[0])
    first = cfg["chapters"][0]["n"]
    errors = []
    step = ["opening the mock LMS"]

    async def answer(route):
        path = unquote(urlparse(route.request.url).path)
        if path == "/mock-lms.html":
            return await route.fulfill(path=HERE / "mock-lms.html")
        name = path.removeprefix("/pkg/")
        if path.startswith("/pkg/") and name in names:
            kind = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".mp3": "audio/mpeg",
                    ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml"}
            return await route.fulfill(body=z.read(name), content_type=kind.get(Path(name).suffix, "application/octet-stream"))
        await route.fulfill(status=404, body="")   # folder URLs included, as on many LMS file servers

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        page = await browser.new_page(viewport={"width": 1600, "height": 960})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and not m.text.startswith("Failed to load resource") and errors.append(m.text))
        page.on("response", lambda r: r.status >= 400 and not r.url.endswith("/favicon.ico") and errors.append(f"{r.status} {r.url}"))
        page.on("crash", lambda _: errors.append(Crashed(step[0])))
        try:
            await steps(page, version, first, step, answer)
        except Exception:
            crash = next((e for e in errors if isinstance(e, Crashed)), None)
            if crash:   # Playwright's own error ("Target crashed") does not say where
                raise Crashed(f"FAIL SCORM {version}: the browser tab crashed while {crash}") from None
            raise
        await browser.close()
    assert not errors, errors
    print("PASS no page errors")


async def steps(page, version, first, step, answer):
    await page.route(f"{ORIGIN}/**", answer)
    await page.goto(f"{ORIGIN}/mock-lms.html?pkg=pkg&v={version}&reset")

    book = lambda: page.frame_locator("#sco").frame_locator("#book")
    await book().locator(".ch").first.wait_for(state="attached")
    log = await page.evaluate("LOG.join('\\n')")
    assert ("Initialize(\"\") -> true" in log) or ("LMSInitialize(\"\") -> true" in log), "the session did not open"
    print(f"PASS SCORM {version}: session opened, contents shown")

    step[0] = "going from the cover to the contents (Open the book)"
    await book().locator("#cover .btn.go").click()   # "Open the book", as a learner does
    step[0] = f"opening chapter {first} from its card"
    await book().locator(f"#ch{first:02d}").click()
    lesson = None
    for _ in range(100):
        lesson = page.frame(url=lambda u: f"/ch{first:02d}/index.html" in u)
        if lesson and await lesson.evaluate("typeof P === 'object' && typeof BEATS === 'object'"):
            break
        await page.wait_for_timeout(100)
    assert lesson, "the chapter card did not open its lesson (folder link not rewritten?)"
    print(f"PASS chapter {first} opened through a folder link")

    step[0] = f"playing chapter {first} to its finish card"
    await lesson.click("#cover")
    await lesson.evaluate("seek(BEATS.length - 1, false)")
    await page.wait_for_timeout(800)
    cmi = await page.evaluate("CMI")
    state = json.loads(cmi.get("cmi.suspend_data", "{}") or "{}")
    assert first in state.get("done", []), f"finish not reported: suspend_data {cmi.get('cmi.suspend_data')!r}"
    status = "cmi.objectives.0.completion_status" if version == "2004" else "cmi.objectives.0.status"
    assert cmi.get(status) == "completed", f"objective 0: {cmi.get(status)!r}"
    print(f"PASS finish card reported: suspend_data {cmi['cmi.suspend_data']}, objective 0 completed")

    # Resume must come from the LMS alone, as on another device: clear the book's localStorage first.
    step[0] = "reloading the LMS to resume"
    await page.evaluate("document.getElementById('sco').contentWindow.document.getElementById('book').contentWindow.localStorage.clear()")
    await page.goto(f"{ORIGIN}/mock-lms.html?pkg=pkg&v={version}")
    await book().locator(f"#ch{first:02d}.done").wait_for(state="attached", timeout=10000)
    print("PASS resume: the chapter's checkmark is back after a reload")


def selftest():
    """A new lesson book with silent timings (3 s a beat, marks spread through it), packaged and checked as both versions."""
    repo = HERE.parents[5]
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        # engine.py looks for engine/ in the working folder: run from the repository to test its engine, not a release
        cwd = repo if (repo / "engine" / "engine.js").is_file() else root
        subprocess.run([sys.executable, SCRIPTS / "new_book.py", "lesson", "scormtest", "--root", root],
                       cwd=cwd, check=True, stdout=subprocess.DEVNULL)
        beats = json.loads((root / "content/scormtest/ch01/narration.en.json").read_text(encoding="utf-8"))["beats"]
        timings = {}
        for id, text in beats.items():
            marks = re.findall(r"\[\[(\w+)\]\]", text if isinstance(text, str) else text["text"])
            timings[id] = {"dur": 3, "marks": {m: round(3 * (k + 1) / (len(marks) + 1), 2) for k, m in enumerate(marks)},
                           "cues": [], "silent": True}
        audio = root / "site/scormtest/ch01/audio/en"
        audio.mkdir(parents=True, exist_ok=True)
        (audio / "timings.js").write_text("window.TIMINGS = " + json.dumps(timings) + ";\n", encoding="utf-8")
        for version, name in (("2004", "scorm2004"), ("1.2", "scorm12")):
            subprocess.run([sys.executable, SCRIPTS / "scorm.py", root / "site/scormtest", "--version", version,
                            "--out", root / "dist"], check=True, stdout=subprocess.DEVNULL)
            asyncio.run(main(root / f"dist/scormtest-{name}.zip"))


if __name__ == "__main__":
    if sys.argv[1:] == ["--selftest"]:
        target = selftest
    elif len(sys.argv) == 2:
        target = lambda: asyncio.run(main(sys.argv[1]))
    else:
        sys.exit(__doc__)
    try:
        target()
    except Crashed as e:
        sys.exit(str(e))
