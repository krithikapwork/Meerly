# Teacher test mode

**Status: Implemented in this PR; iPhone check pending.** Requested
Dec 19, 2026 so the teacher can preview what she just recorded,
exactly as a student would practise it, before anything is published
to Drive.

## Purpose

Normally, student view shows only Drive + built-in lessons — a lesson
recorded on the phone is invisible there until it reaches Drive.
Test mode lifts that guard **inside the teacher link only**, for
previewing.

## Screens and exact labels

- Toggle at the very bottom of **Your lessons**, just above
  "Switch to student view": **Test mode: Off** / **Test mode: On**
  (quiet text button, `aria-pressed` reflects state, bolder/maroon
  when on).
- While on, a clear maroon pill bar reading **Test mode** sits at
  the top of the student Lessons screen and the practice screen, so
  a preview is never mistaken for what real students see. It never
  shows in teacher view proper.

## Behaviour rules

- **On:** switching to student view (inside the teacher link) shows
  Drive + built-in lessons **plus** every lesson on this phone, all
  types (line-by-line recordings, YouTube, full-song line wavs),
  practised exactly as a student would: select/portions,
  Play/Stop, modes, speed, long-press, captions in both scripts
  with the toggle.
- A phone lesson with the same name as a Drive/built-in lesson
  replaces that entry in the preview — so a line just recorded into
  Hare Rama appears as Line 3. Preview uses copies; practising never
  edits the teacher's own lessons.
- Lessons with no playable lines yet (e.g. just created, nothing
  recorded/marked) are skipped in the preview list.
- **Off:** student view is Drive + built-in only, exactly what a
  real student sees. Turning it off drops phone lessons from the
  student list immediately on the next student-view entry.
- **Not remembered:** test mode is in-memory only — never written to
  localStorage/IndexedDB. Reloading the app turns it off.
- The student link (`index.html`) has no test-mode code at all and
  can never show local teacher recordings.

## Implementation notes

- `js/teacher/test-mode.js` (teacher page only) holds the state and
  exposes two hooks: `window.__meerlyTestMode()` and
  `window.__meerlyLocalLessons()`. Absent hooks = off.
- `js/teacher-practice/lessons-drive.js` merges local lessons in
  `withLocalLessons()`, which always starts from the
  `studentLessons()` guard; the student page's own copy of that file
  has no merge. The bar is painted by `paintTestModeBar()` on the
  lessons and practice screens.

## Acceptance checks

- Default off; on includes phone lessons/lines (all types); off
  excludes them; fresh load (reload) excludes them; student bundle
  contains no test-mode code — all covered by automated tests.
- iPhone: record a local lesson → Test mode: On → Switch to student
  view → lesson visible and practiceable under the Test mode bar →
  reload → student view no longer shows it; student link unchanged.
