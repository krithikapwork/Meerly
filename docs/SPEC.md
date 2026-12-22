# Meerly — specification

**Meerly — More than just practice.** A phone-first web app for practising
a sloka (or any short piece) one line at a time: hear a line, repeat it,
loop the lines you choose.

This folder is the written spec of what was implemented, one file per
feature, so it can be read start to finish — or handed to another
developer/agent to recreate the app. Each feature file says plainly
whether it is **Implemented** or Built Dec 19, 2026.

## The app in one page

- **Two links, one repo.** The student page is `index.html`. The teacher
  page is a separate, unguessable numbered HTML file in the same repo
  (keep that link private — it is not linked from the student page).
  The student page contains **no** teacher, recording, or sign-in code
  at all; the teacher page contains both the student pages and the
  teacher pages.
- **Lessons are lines.** A lesson is an ordered list of lines. Each line
  is a short piece of audio (recorded line by line, or a tight line wav
  cut from one full recording), or a marked portion of a YouTube video.
  One type per lesson, chosen when the lesson is created; types never
  mix inside a lesson.
- **Captions are separate, for every type.** `captions.txt` holds words
  only, one caption per line (blank = no caption); optional
  `captions-devanagari.txt` is the same order in Devanagari, with a
  quiet देवनागरी | English (Devanagari left) toggle for students when it exists.
  `lines.txt` holds times only (hundredths, gaps allowed) for full-song
  and YouTube lessons. Legacy manifests/filename captions still read
  and migrate on Push; the old file is trashed only after the new
  files are written.
- **No aligner model in the app.** On-phone full-song splitting is
  pause detection + caption count. A forced-alignment model
  (vedic-aligner, ~122MB ONNX) stays an offline teacher-side tool that
  produces the same `lines.txt` / captions / line wavs for upload to
  Drive; those files read in the app unchanged. No model download.
- **Practice is looping.** Everything is selected by default. Play plays
  every selected line (or selected portion of a line) in order, skips
  deselected lines, and loops. Modes add a one- or two-line-length pause
  to repeat in. Speed is 0.25×–2×, default 1×.
- **The teacher page is the student page, plus tools.** Inside a lesson
  the teacher listens exactly like a student, with record / edit /
  delete / reorder added — nothing else differs.
- **Google Drive is the library.** Lessons live in Drive folders
  (folder = lesson). Students paste a folder link and read it without
  signing in. The teacher signs in with Google to write. Until Drive
  is connected, lessons live on the teacher's phone (IndexedDB) and
  survive reload.
- **Student view shows only Drive + built-in.** Phone-saved lessons
  never appear in student view — except in teacher
  [test mode](features/test-mode.md), which exists only inside the
  teacher link and turns itself off on reload.
- **Current lesson(s).** Assignments for everyone, in
  `assignment.txt` at the Meerly Lessons root: pairs of lines
  (lesson name, then a line range like `1-8`), repeated for
  more than one current lesson, shown in file order. Student
  home shows a Current lesson section first ("Current
  lessons" when more than one), one row per assignment, and
  Practice opens scoped practice: only the range lines shown
  (original numbers), rest hidden entirely; library open
  shows all lines. Invalid/missing-lesson entries are
  skipped, valid ones still show; no valid entries = no
  section; a range past the end clamps. Plain text, editable
  by hand in Drive (RTF wrapping from a rich-text editor is
  tolerated); teacher Save is local-first and writes a
  single entry, Push writes or trashes the file. No
  accounts, no dates.
- **Built-in starter.** "Hare Rama" (2 lines, the teacher's own
  recording) ships inside the app and is always there, online or off.
- **No server, no build step.** Plain HTML/CSS/JS served as-is by
  GitHub Pages. No accounts, no tracking, no demo content: the app
  must always look like the final shipped app.

## Feature specs

| Feature | Status |
| --- | --- |
| [Design](features/design.md) | Implemented |
| [Student view](features/student-view.md) | Implemented |
| [Teacher view](features/teacher-view.md) | Implemented |
| [Teach page](features/teach-page.md) | Built, not live |
| [Line-by-line lessons](features/line-by-line-lessons.md) | Implemented |
| [Playback](features/playback.md) | Implemented |
| [YouTube lessons](features/youtube-lessons.md) | Implemented |
| [Full-song lessons](features/full-song-lessons.md) | Implemented (full recording + tight line wavs, v45) |
| [Google Drive](features/google-drive.md) | Implemented; keys merged (PR #14), teacher sign-in + save verified on iPhone Dec 19, 2026; student read needs Meerly Lessons shared Anyone-with-link Viewer |
| [Teacher test mode](features/test-mode.md) | Implemented in this PR; iPhone check pending |
| [Storage and offline](features/storage-and-offline.md) | Implemented |
| [Errors](features/errors.md) | Implemented |
| [Deployment and tests](features/deployment.md) | Implemented |

## Architecture / file map

Each JavaScript file is an IIFE that receives its namespace object as
`M`; shared state and functions live on `M` (e.g. `M.current`,
`M.playLine(...)`). Files load in the order listed in the HTML —
keep that order when adding a file.

- `index.html` — student page markup (screens only)
- `teacher-*.html` — teacher page markup (student + teacher screens)
- `styles.css` — student styles; `css/teacher.css` — teacher page
  styles (its design drifted slightly, so it keeps its exact rules)
- `config.js` — Drive API key + phone cache cap (`CACHE_CAP_MB: 200`),
  loaded on both pages
- `js/teacher/config.js` — Google OAuth client ID + storage cap
  (`STORAGE_CAP_GB: 2`), teacher page only
- `assets/mirabai.webp`, `assets/lessons/hare-rama/line-1.mp3`,
  `line-2.mp3` — Mirabai image and bundled starter audio, real files;
  `assets/mirabai.js` / `assets/bundled-lesson.js` point at them and
  carry line sizes. Home-screen icons in `assets/icon-*.png` +
  `apple-touch-icon*.png`, wired via `manifest.webmanifest` (Meerly)
  and `manifest-teacher.webmanifest` (Meerly Teacher)
- `js/shared/helpers.js` — escaping, icons, waveform bars (34 bars),
  durations, captions.txt / captions-devanagari.txt parsing,
  English/Devanagari toggle, assignment.txt parse/resolve,
  lines.txt time format, Mirabai painting,
  service-worker registration, URL fragment removal
- `js/shared/youtube.js` — YouTube link/lines.txt parsing (legacy
  markers too), embedded player creation, expand/fullscreen,
  practice playback engine
- `js/shared/full-song.js` — full-song lines.txt parsing, pause /
  caption-count splitting with tight trim, merge/split line helpers
- `js/student/` — student features (`window.MeerlyStudent`): `state`,
  `lessons-drive`, `waveform-controls`, `lesson-lines`, `playback`,
  `controls-settings`, `connect-settings`, `youtube-playback`
- `js/teacher-practice/` — the practice page as seen on the teacher
  link (`window.MeerlyTeacherPractice`): `state`, `lessons-drive`,
  `waveform-controls`, `lesson-lines`, `playback`,
  `navigation-settings`, `youtube-playback`. Same practice behaviour,
  plus teacher extras and the test-mode merge
- `js/teacher/` — teacher features (`window.MeerlyTeacher`): `config`,
  `state`, `local-store`, `view-switch`, `test-mode`, `sign-in-drive`,
  `lessons`, `lesson-edit`, `record`, `record-trim-playback`,
  `save-upload` (WAV encode, Push/migration), `assignment`
  (current-lesson panel + root `assignment.txt` Push),
  `captions` (both
  scripts, all types), `youtube-lesson`, `full-song` (editor)
- `sw.js` — service worker (offline shell; see
  [storage and offline](features/storage-and-offline.md))
- `tests/meerly.test.mjs` — regression checks, plain Node

The student and teacher-practice folders are parallel implementations
of the same practice page. A behaviour change to practice usually has
to be made in both, and tests assert the shared rules on both pages.

## Rules that must never regress

1. Play plays **all** selected lines in order, auto-advances with no
   extra tap, skips deselected lines, plays only the trimmed portion
   of a trimmed line, then loops. Stop stops. Play again after Stop
   works.
2. One primed media element per line; never swap `src` on a shared
   element (iPhone refuses playback outside a tap after line 1).
3. Long-press a line plays from that line around the loop, with the
   gold-fill + "▶ Play from here" cue while holding.
4. Student view = Drive + built-in only (test mode excepted, teacher
   link only, off after reload). Student page ships no teacher code.
5. Teacher lesson page = student practice page + record/edit/delete/
   reorder only.
6. Legend, Drive status, and storage sit at the very bottom of
   teacher screens. The view row is one straight line at the top:
   current view ("Teacher view" / "Student view") quiet at the
   left, information only; the switch worded as an action
   ("Switch to student view") quiet at the right, same baseline,
   in normal flow so they never overlap. The standalone student
   page has no view row.
7. Every button is visibly disabled when its action doesn't make
   sense; back goes one step back where that makes sense, not forced
   Home; no dead ends.
8. Minimal words. No helper text, captions, or phrases beyond the
   labels in these specs.
