# Meerly

More than just practice.

Plain HTML/CSS/JS, no build step. GitHub Pages serves this repo as-is:
the student page is `index.html`; the teacher page is the separate
numbered HTML file (keep that link private).

## Where things live

- `index.html` — student page markup (screens only)
- `teacher-*.html` — teacher page markup (student + teacher screens)
- `styles.css` — student styles; `css/teacher.css` — teacher page styles
  (its design had drifted slightly, so it keeps its exact rules)
- `config.js` — Drive API key placeholder + cache cap.
  `js/teacher/config.js` adds the Google OAuth client ID + storage cap
  (teacher page only)
- `assets/mirabai.webp`, `assets/lessons/hare-rama/line-*.mp3` — Mirabai
  image and bundled Hare Rama starter audio, real files (replace the mp3s
  to update the starter); `assets/mirabai.js` / `assets/bundled-lesson.js`
  point at them. Home-screen icons in `assets/icon-*.png` +
  `apple-touch-icon*.png`, wired via `manifest.webmanifest` (Meerly) and
  `manifest-teacher.webmanifest` (Meerly Teacher)
- Shared pieces, used by the student app and the new teacher page. Before building
  something, look here; anything needed in two places belongs here, once:
  `worker/rules.js` (the rules of a lesson, also used by the lesson service),
  `js/shared/ui.js` (icons, time display, speed buttons), `css/colors.css` (colours)
- `js/shared/helpers.js` — escaping, icons, waveform bars, durations
- `js/student/` — student features: `state`, `lessons-drive`,
  `waveform-controls`, `lesson-lines`, `playback`, `controls-settings`,
  `connect-settings`
- `js/teacher-practice/` — the practice page as seen on the teacher link
  (same features, plus record/edit/delete/reorder controls)
- `js/teacher/` — teacher features: `state`, `view-switch`, `test-mode`,
  `sign-in-drive`, `lessons`, `lesson-edit`, `record`,
  `record-trim-playback`, `save-upload`

Each feature file is an IIFE receiving its namespace object as `M`
(`window.MeerlyStudent`, `window.MeerlyTeacherPractice`, or
`window.MeerlyTeacher`); shared state/functions live on `M`, e.g.
`M.current`, `M.playLine(...)`. Files load in the order listed in the
HTML — keep that order when adding a file.

## Editing

Edit the one feature file, open a pull request, review the diff.
Playback note: each line has its own media element, primed inside the
Play tap; never swap `src` on a shared element (iOS refuses playback
outside a tap after the first line).

## Specification

`docs/SPEC.md` is the readable spec of what was implemented, one
file per feature in `docs/features/` — detailed enough to recreate
the app, with designed-but-not-built features marked as such.

## Still pending

- Teacher iPhone Google Drive sign-in test (keys merged in PR #14)
- iPhone re-test of playback on the live Pages links

## Tests

GitHub Actions runs the regression checks in `tests/` on every pull
request and on pushes to `main` (`.github/workflows/tests.yml`).
Run them locally with plain Node, no dependencies:

    node --test tests/*.test.mjs

They check, among other things: the student page contains no
teacher/record/sign-in code, every referenced file exists, all
JavaScript parses, the speed slider is 0.25×–2× defaulting to 1×,
Clear portions and Play/Stop disabled states are wired, trimmed
portions yellow only inside the selection, back buttons exist, and
the bundled Hare Rama lesson has 2 lines. They cannot prove audible
iPhone playback, microphone capture, or Google Drive behaviour —
those still need a real device / configured Google keys.
