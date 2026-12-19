# Full-song lessons

**Status: Built Dec 19, 2026.** New lesson offers three types —
**Line by line**, **YouTube video**, **Full song** — one type per
lesson, no interleaving. New lesson name auto-fills the next
unused "Lesson 1 / 2 / 3…", editable before Create.

## Purpose

The teacher has one full recording of a piece. Instead of recording
line by line, she uploads (or records) the whole song once and splits
it into practice lines.

## Behaviour

- Source: **Upload audio** (on iPhone, Voice Memos are saved to
  Files first, then picked — the editor says so) or **● Record**
  the full song in the app.
- **Split screen:** waveform with draggable cut handles (↔), play/
  pause with time, speed 0.25×–2× while splitting, and split
  controls in **one row, on the same line**:
  `Pauses ≥2s ⌄` | `Every 45s ⌄`
  - Changing the pauses select re-splits at obvious pauses
    (≥1s / 1.5s / 2s / 3s; short breaths ignored, cut mid-pause).
  - Changing the every select re-splits every 30 / 45 / 60 / 90s.
- Lines are listed under the waveform. Fix wrong splits by dragging
  cut handles, **Merge ↑**, **Split** (at the playhead if it is
  inside the line, else midpoint), **Delete**, and **▶ Hear line**.
  Caption under each line, editable by the teacher, read-only for
  students. Then **Save lesson**.
- Practice is the same practice page and rules as
  [playback](playback.md): select/portions (trim fractions apply
  inside the line's segment), auto-advance, loop, modes, speed,
  long-press play-from-here. Each line plays its portion of the
  full audio; the waveform shows that line's slice.
- Teacher: opening a full-song lesson with lines goes to the
  practice page (status icons per line); **Edit lines** / pencil
  reopens the split editor from the original audio for re-splitting.
  Delete line/lesson and reorder work as for other types; markers
  are rewritten on **Push to Drive**; Save lesson is local only
  (orange ●), even signed in. Test mode previews phone-only full-song
  lessons in student view. Student view (real) shows only Drive +
  built-in; the student bundle has no editor/record code.

## Data — markers, not clips

- No per-line audio files. One source plus a small text marker
  file (start/end to a tenth of a second + captions); the student
  app plays portions from the source.
- Drive layout:
  - `Meerly Lessons/<Lesson>/000 - full.m4a` — the original
    (extension follows the upload), kept after save so the lesson
    can be re-split later; re-uploaded only if replaced
  - `Meerly Lessons/<Lesson>/000 - lines.txt` — markers/captions,
    plain text, editable by hand in Drive:
    ```
    Meerly full-song lesson
    0:00.0-0:42.5 caption words
    0:44.0-1:20.0 more words
    ```
  - No `001.m4a`, `002.m4a`, … for this type.
- Folder = lesson; the student app reads `000 - full.*` +
  `000 - lines.txt` to know the type and lines. A lone full file
  without markers is not shown as a line. (Marker text files exist
  only for full-song and YouTube lessons.)
- On the phone (IndexedDB) the full audio blob + markers persist
  across reload until Drive save; storage meter counts the full
  file once.

## Verification

- Regression tests: marker round-trip, pause/every split, merge/
  split, segment trim helpers, student Drive read shape, editor
  controls, save-anytime, local persistence fields, student-bundle
  guard. Not iPhone-verified: Voice Memos → Files → pick, record,
  cut-handle dragging, and segment playback on device still need
  her consolidated check.
