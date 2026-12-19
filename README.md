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
- `assets/mirabai.js`, `assets/bundled-lesson.js` — Mirabai image and the
  bundled Hare Rama lesson as data URIs (the push tooling is text-only,
  so binary asset files cannot be pushed through it yet)
- `js/shared/helpers.js` — escaping, icons, waveform bars, durations
- `js/student/` — student features: `state`, `lessons-drive`,
  `waveform-controls`, `lesson-lines`, `playback`, `controls-settings`,
  `connect-settings`
- `js/teacher-practice/` — the practice page as seen on the teacher link
  (same features, plus record/edit/delete/reorder controls)
- `js/teacher/` — teacher features: `state`, `view-switch`,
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

## Still pending

- Google Drive API key + OAuth client ID (placeholders in config)
- iPhone re-test of playback on the live Pages links
