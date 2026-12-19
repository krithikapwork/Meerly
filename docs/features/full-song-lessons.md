# Full-song lessons

**Status: Designed, not built.** Nothing in this file is in the app
yet: the New lesson form offers only **Line by line** and
**YouTube video**, and no full-song code exists. This is the agreed
design to build later, after YouTube lessons.

## Purpose

The teacher has one full recording of a piece. Instead of recording
line by line, she uploads (or records) the whole song once and splits
it into practice lines.

## Designed behaviour

- One type per lesson, chosen at **+ New lesson** → full song (third
  type, beside Line by line / YouTube video). No interleaving.
- Source: upload a full audio file (on iPhone, Voice Memos files are
  saved to Files first, then picked — to be tested on device) or
  record the full song in the app.
- **Split screen:** split controls in **one row, on the same line**,
  clearly a choice:
  `Pauses ≥2s ⌄` | `Every 45s ⌄`
  - Split at obvious pauses (~1.5–2s default, adjustable; short
    breaths ignored), or
  - split every N seconds (customizable, not only 1 minute).
- After auto-split, lines are listed. Fix wrong splits by dragging
  cut handles (↔) on the waveform, merging lines, splitting a line
  again, and tapping ▶ to hear that line. Then **Save lesson**.
- Slow playback (same 0.25×–2× speed control) is available while
  marking/splitting, as in the YouTube editor.
- Caption under each line, editable by the teacher, read-only for
  students.
- Practice is the same practice page and rules as
  [playback](playback.md): select/portions, auto-advance, loop,
  modes, speed, long-press.

## Designed data — markers, not clips

- Do **not** store shorter per-line audio files. One source plus a
  small text marker file (start/end + captions); the student app
  plays portions from the source.
- Drive layout:
  - `Meerly Lessons/<Lesson>/000 - full.m4a` — the original, kept
    after save so the lesson can be re-split later
  - `Meerly Lessons/<Lesson>/000 - lines.txt` — markers/captions
  - No `001.m4a`, `002.m4a`, … for this type.
- Folder = lesson; the student app reads the folder to know the
  type and lines. (Marker text files exist only for full-song and
  YouTube lessons; line-by-line lessons need none.)

## Before building

- Design/mock first and get approval, as with every new feature.
- Verify the Voice Memos → Files → pick flow on iPhone.
- Add regression tests alongside the existing suite; verify the full
  checklist, including student-view guard and test mode.
