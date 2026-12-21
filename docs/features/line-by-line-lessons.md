# Line-by-line lessons

**Status: Implemented.** The original lesson type: record one line at
a time. Chosen at **+ New lesson** → **Line by line**.

## Purpose

The teacher sings/speaks one line, trims it, saves it; students
practise line by line. Adding lines later and editing one line
without touching the rest are core.

## Record screen (one screen, exact labels)

- "Teacher view" label, back arrow (to the lesson), lesson title,
  "Line N", a **Words** input (the caption shown under the line)
  with a pencil icon, a big record orb, clock `0:00`, and a state
  word: "Tap to record" / "Recording" / "Paused" / "Play back" /
  "Playing".
- Idle: **Tap to record**. Recording: **Pause** / **Stop**. Paused:
  **Resume** / **Stop** (pause freezes, resume appends to the same
  take). The orb mirrors these actions. A live waveform grows while
  recording (34 bars, from the mic analyser).
- After Stop only: the waveform can be drag-trimmed (drag a portion,
  or drag the start/end handles; a too-small drag resets to the
  whole take), **Play back** (cursor sweeps the waveform; only the
  trimmed portion yellows as it plays), **Save**, and
  **Clear & re-record**.
- While recording/paused, back is disabled — a take is never thrown
  away by a stray tap. While saving, everything on the screen is
  disabled and Save reads "Saving…".
- Editing an existing line (pencil on the practice page) opens the
  same screen with the take loaded, caption filled, ready to trim,
  play back, re-record, or save over the line.
- Plain-words errors: "Microphone not allowed.",
  "This line couldn't load.", "Couldn't save. Try again."

## Behaviour rules

- Recording uses `getUserMedia({audio:true})` + `MediaRecorder`
  (200ms chunks). On stop, the take is decoded for waveform peaks
  and true duration.
- Save trims to the selected portion, encodes a mono 16-bit WAV,
  and appends it as the next line (or replaces the edited line).
  Caption comes from the Words input.
- Save is local-first even signed in: the line stays on the
  phone (orange ●) in IndexedDB as an audio blob until explicit
  **Push to Drive** uploads it as `001.wav` (plain number =
  position; caption in captions.txt), the line gains its Drive
  id (✓ icon), and an edited line's old Drive file goes to
  Trash on Push.
- After saving, she lands back on the lesson practice page and can
  immediately Play through the new line (1→2→3→loop).
- Entering Record stops practice playback. Leaving via back discards
  an unsaved take and stops the mic.
- No per-line recording cap; the 2 GB overall cap applies (see
  [teacher view](teacher-view.md)).
- Video files already in a Drive lesson folder play as lines and can
  mix with audio lines; recording itself is audio-only.

## Data

- Drive: `Meerly Lessons/<Lesson>/001.wav`, `002.wav`, … plus
  `captions.txt` — one caption per line in order, a blank line
  means that line has no caption, a long caption is one long
  file line (it wraps only on screen). Sample:

  ```
  Dhyana slokam/
    001.wav
    002.wav
    captions.txt      Janmadhyasya yathonvayadh
                      (blank line = Line 2, no caption)
    captions-devanagari.txt   optional, same order
  ```

  Captions are never stored in file names. Legacy
  `001 - caption.wav` names are read as fallback and migrate on
  the next Push: captions.txt is written first, then audio files
  are renamed plain; if the captions.txt write fails, filenames
  are left untouched so no caption is lost.
- **Captions page** (teacher lesson, quiet **Captions** button,
  every lesson type): paste the whole sloka at once (one
  caption per line, assigned in order) or edit individual
  captions; both stay in sync. English and Devanagari are
  edited side by side in the same order — editing one never
  destroys the other's alignment, and reorder/delete move the
  caption pair with the line. A count mismatch shows plainly
  ("12 captions, 10 lines") and extra captions of both scripts
  are kept, never dropped. Save is local-first (orange ●);
  Push to Drive writes/updates `captions.txt` and, when
  present, `captions-devanagari.txt`. Reorder/delete/insert +
  Push rewrites both in the new order.
- Phone: IndexedDB `meerly-teacher`, key `lessons` (see
  [storage and offline](storage-and-offline.md)).

## Acceptance checks

- Record → save → Play advances through the new line and loops;
  Stop → Play again works; long-press from the new line works.
- Trim portion yellows only inside the selection, in review and in
  practice.
- Record Line N label always matches the record screen's Line N.
