# YouTube lessons

**Status: Implemented** (built before full-song lessons, by design).
Chosen at **+ New lesson** → **YouTube video**. One type per lesson;
YouTube lines never mix into a line-by-line lesson.

## Purpose

Turn part of a YouTube video into practice lines without storing any
video: paste a link, mark start/end while it plays, and students
practise those portions from the embedded player.

## Teacher editor — Setup → Split → Review (redesign Dec 19, 2026)

Three phases, never mixed. Existing lessons open in Review with
lines/captions preserved; fresh lessons open in Setup. View row:
"Teacher view" left, "Switch to student view" right, one line.

### 1 · Setup (all split settings live here only)

- Link input (placeholder "YouTube link") + **Load**, the player
  large (16:9, fully visible) with **⛶ Expand** / **⛶ Smaller**.
- Split by **Listening** (main flow, default) or **Every…**
  30s / 45s / 1 min / 90s (default Every 1 min).
- **Speed** slider 0.25×–2× (always starts at 1× in the editor),
  **Skip intro** (m:ss start offset), **Captions** on/off
  (off hides caption inputs in Review; caption text is kept).
- **Start splitting** (Listening) seeks to Skip intro and plays.
  In Every… mode it reads **Split**, is disabled with a plain
  note ("Load a video first" / "Waiting for the video length…" /
  "Couldn't get the video length. Tap Load to try again.") until
  the duration is known — never hangs — and auto-split lands in
  Review, which is the preview. Existing lines ask inline
  "Replace the lines?" **Replace** / **Keep**; replacing keeps
  captions by line number.
- **Clear lines** (only when lines exist) clears at once with
  **Undo**. Loading a different video clears markers made
  against the old one.
- Accepted links: watch, youtu.be, embed, shorts, live URLs, or
  a bare 11-character video id. Anything else: "That doesn't
  look like a YouTube link."

### 2 · Split (clean — listen and tap)

- A small **✂ Split** pill sits ON the player itself, top-right
  corner, clear of YouTube's native bottom controls. No big
  button, no Mark start/end, no split-every controls here.
- Tap the pill while it plays: a cut lands at the current time,
  the video never pauses/seeks/scrolls. Splits are cut points;
  lines are what is between cuts and renumber automatically.
- **Replay refines**: seek back, play, tap again — the cut
  inserts in time order and later lines renumber. A tap within
  1s of an existing cut is ignored ("Already a split there.").
  Splitting a captioned line keeps the caption with the FIRST
  part; the second part starts blank.
- Timeline strip shows cuts + moving playhead; status reads
  "1:24 / 3:40 · Line 3 of 5 · listening…"; lines forming below.
- Quiet **↩ Undo split** / **⚙ Settings** (back to Setup) /
  **Finish →**. Finish closes the open tail where she stopped
  listening and goes to Review.

### 3 · Review (fix, caption, save)

- Each line: **▶ Line N** (tap = preview that segment only +
  expand controls), times, a small quiet **🗑** right next to
  the line (small icon, finger-sized tap padding), caption
  input under the line.
- Delete is immediate with **Undo**, no confirmation. Deleting
  a middle line leaves that segment OUT — the gap is preserved,
  neighbours do not merge across it, lines renumber, and the
  gap round-trips through Save / Push / student reading.
- Expanded line: **Extend −10s / −2s / +2s / +10s** moves the
  end boundary (a contiguous neighbour's start follows, clamped
  so no line vanishes or crosses its neighbour) and
  **Merge ↑ / Merge ↓** joins lines and captions (space-joined),
  with Undo.
- **← Split again** returns to Split to replay and refine;
  **⚙ Settings** returns to Setup. **Save lesson** is local
  only; **Push to Drive** stays separate. **Delete lesson**
  deletes at once with Undo.
- Expand: native fullscreen where the browser allows it; on
  iPhone an in-page expanded sticky player. Exiting returns
  cleanly.

## Practice

- The same practice page, with the player large above the lines and
  **⛶ Expand**. Select/deselect, portions (trim within a marked
  line), Play all selected in order, auto-advance, loop, Stop,
  modes (Practice along plays through; Repeat after teacher: line full volume, same segment replays at the Your turn volume (Settings slider 0-100%, default 0% muted video only, badge "Your turn"; low = quiet, 100% = same volume; on iOS the player ignores setVolume, so the slider snaps to 0/100 there), then next selected line full volume; Repeat twice: two such rounds per line), speed, long-press play-from-here, caption
  under the line, now-playing highlight — all as in
  [playback](playback.md).
- While the app says Playing, a watchdog restarts the player if a seek or mode change left it paused, so no mode sits stopped.
- While lines are playing, the native YouTube controls are
  disabled: a dim shield over the player takes taps so native
  play/pause/seek cannot fight line playback (the ⛶ expand icon
  stays usable above it). Stop/end removes the shield and native
  play resumes from its cursor. Student and teacher practice.
- Segment timing guards against stale player time after a seek, so
  a line never finishes early or loops on itself.
- A video that blocks embedding shows plain words —
  "This video can't play here. Try another video." (or "This video
  couldn't load. Try again.") — and Play is disabled.

## Leaving stops the video

Editor back, Save, delete, switch view, Home, opening another
lesson, hiding the tab, and page hide all stop every YouTube player
(editor and practice are separate players; both go quiet). Reopening
an unsaved lesson returns to the editor with link and lines intact
and a controllable player — no dead end.

## Data — markers, not clips

- Phone: lesson type, video id, and lines (start/end seconds +
  caption) in IndexedDB; survives reload; orange ● until saved to
  Drive.
- Drive: one small text file in the lesson folder,
  `<Lesson name>.txt` (e.g. `Sudhamayee.txt`), created or
  updated in place; older `000 - youtube.txt` markers still
  read and are renamed to the lesson name on the next Push,
  and renaming the lesson + Push renames folder and marker:

  ```
  Meerly YouTube lesson
  https://www.youtube.com/watch?v=VIDEOID
  0:00-0:42 caption words
  1:04-1:20 more words
  ```

  Plain text, readable and fixable by hand. Times are whole seconds
  in the file. No video or audio clips are stored.
- Students read the marker file from the folder and play portions
  from the embedded player. A phone-only YouTube lesson never
  appears in student view (except teacher test mode).
- Save lesson is local only (orange ●), even signed in; explicit
  **Push to Drive** writes/updates the marker file. Save lesson is
  disabled until there is a video and ≥1 line.
- Teacher reorder/delete of lines is local and unsynced until
  **Push to Drive** rewrites the marker file.

## Acceptance checks

- Setup: link + Load, Listening picked, Start splitting → Split
  screen, small ✂ pill on the player; tap at each line end →
  Line 1/2/3 form while it keeps playing; Finish → Review with
  the tail closed where she stopped.
- Replay in Split, tap inside Line 2 → it becomes two lines,
  later lines renumber, caption stays with the first part; tap
  on an existing cut → ignored, no duplicate.
- Setup Every 1 min on a >2 min video → Split lands in Review
  with 0:00–1:00, 1:00–2:00, last partial; again → Replace
  keeps captions, Keep changes nothing.
- Review: small 🗑 deletes a middle line at once (Undo brings
  it back); without Undo the gap survives Save → Push → student
  view. Extend ±2/±10 moves the boundary and the neighbour;
  Merge ↑/↓ joins lines and captions.
- Caption, Save → orange; Push writes the same markers; practise
  1→2→loop, Stop, deselect, long-press Line 2; leave while
  playing → silence; reopen → Review, controllable player.
- Player fully visible in editor and practice; expand/smaller;
  editor speed starts at 1×; stamp v42 in the bottom border.
- iPhone embed audibility/advance needs the device check.
