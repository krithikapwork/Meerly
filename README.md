# Meerly

More than just practice.

Plain HTML/CSS/JS, no build step. GitHub Pages serves this repo as-is.

## Where things live

| Part | Files |
| --- | --- |
| Student app | `index.html`, `styles.css`, `js/student/` |
| Teacher page | `teach.html`, `css/teach.css`, `js/teach/` |
| Its Live and Preview views | `preview.html`: the student app itself, in a frame |
| Shared by both | `worker/rules.js` (the rules of a lesson, also used by the service), `js/shared/ui.js` (icons, time display, speed buttons), `css/colors.css` (colours), `js/shared/helpers.js` (captions, times, practice), `js/shared/full-song.js`, `js/shared/youtube.js` |
| Lesson service (Cloudflare) | `worker/`; how to set it up is in `worker/README.md` |
| Version number and its notes | `config.js`, `docs/releases.md` |
| What each screen does | `docs/SPEC.md`, `docs/features/` |
| Tools for a computer | `aligner/`, `tools/` |
| Checks | `tests/` |

Before building something, look in the shared files. Anything needed in two
places belongs there, once.

Each student file is a function that gets `window.MeerlyStudent` as `M`; each
teacher file gets `window.MeerlyTeach` as `T`. What files share lives on it. They
load in the order listed in the page: keep that order when adding a file.

## Editing

- After changing the teacher page or a shared file: `node tools/teach-version.mjs`.
- After changing the student app: raise the number in `index.html` (`?v=`) and `sw.js`.
- Every release gets the next number in `config.js` and notes in `docs/releases.md`.

Playback note: each line has its own media element, primed inside the
Play tap; never swap `src` on a shared element (iOS refuses playback
outside a tap after the first line).

## Specification

`docs/SPEC.md` is the readable spec of what was implemented, one
file per feature in `docs/features/` — detailed enough to recreate
the app, with designed-but-not-built features marked as such.

## Tests

GitHub Actions runs the regression checks in `tests/` on every pull
request and on pushes to `main` (`.github/workflows/tests.yml`).
Run them locally with plain Node, no dependencies:

    node --test tests/*.test.mjs

They cannot prove audible iPhone playback or microphone recording: those need a
real phone. `tests/student_browser.py` tries the student app in a real browser.
