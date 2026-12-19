# YouTube lessons

**Status: Implemented** (built before full-song lessons, by design).
Chosen at **+ New lesson** → **YouTube video**. One type per lesson;
YouTube lines never mix into a line-by-line lesson.

## Purpose

Turn part of a YouTube video into practice lines without storing any
video: paste a link, mark start/end while it plays, and students
practise those portions from the embedded player.

## Teacher editor (exact labels)

- "Teacher view" label, back arrow, lesson title, link input
  (placeholder "YouTube link") + **Load** (disabled until the link
  parses), the video player large (16:9, fully visible, never
  cropped or wider than the phone), **⛶ Expand** / **⛶ Smaller**,
  **Speed** slider 0.25×–2× (always starts at 1× in the editor,
  never inherits a saved speed), a big **✂ Split here** button
  (disabled until the player is ready): tap it while the video
  plays and each tap ends the next line at the current time —
  Line 1 from 0:00 (or a marked start), Line 2 from there, and
  so on, back to back with no gaps; the video keeps playing,
  lines appear below as they are made, captions are typed after,
  and the status line reads "Line N from 0:42 — tap Split here".
  A tap under half a second after the last cut says "Too close
  to the last split." and a tap before it says "That is before
  the last split." — neither makes a line. **Undo last split**
  appears once a split is made and removes just that line.
  Saving after tap-to-split closes the final partial line closes where she stopped listening on Save
  end of the video. **Mark start** / **Mark end**
  (disabled until the player is ready; Mark end also needs a start),
  a pending line note ("Line N starts at 0:42 — tap Mark end"),
  **Every 30s / 45s / 1 min / 90s** (default **Every 1 min**) +
  **Split**, like full-song split: tapping makes lines
  0:00–1:00, 1:00–2:00, … with the last line running to the end
  of the video. Split is disabled with a plain note ("Load a
  video first" / "Waiting for the video length…") until the
  player reports the duration. If lines already exist, an inline
  "Replace the lines?" **Replace** / **Keep** confirm appears;
  replacing keeps captions by line number. Split lines are
  edited, captioned, previewed and deleted like marked lines,
  the marked lines, **Save lesson**, **Delete lesson** (deletes
  at once, no confirmation; "Deleted <name>" **Undo** bar for
  8 seconds), legend at
  the bottom.
- Each marked line: "Line N", times `0:42–1:20`, a **Caption** input
  (shown under the line for students), **▶ Preview**,
  **Start = now**, **End = now**, **Delete**. Preview plays just
  that portion and pauses at its end. Start/end adjustments must
  keep at least 0.2s of line.
- Accepted links: watch, youtu.be, embed, shorts, live URLs, or a
  bare 11-character video id. Anything else: "That doesn't look
  like a YouTube link." Loading a different video clears markers
  made against the old one.
- Mark end at or before the start: "Mark end after the start."
- Expand: native fullscreen where the browser allows it; on iPhone
  an in-page expanded sticky player that stays fully visible while
  scrolling to the controls. Exiting returns cleanly.

## Practice

- The same practice page, with the player large above the lines and
  **⛶ Expand**. Select/deselect, portions (trim within a marked
  line), Play all selected in order, auto-advance, loop, Stop,
  modes (Practice along plays through; Repeat after teacher: line full volume, same segment replays muted (video only, badge "Your turn"), then next selected line full volume; Repeat twice: two such rounds per line), speed, long-press play-from-here, caption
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

- Play a video and tap **✂ Split here** at each line end →
  Line 1/2/3 appear back to back while it keeps playing; a
  double-tap and a tap before the last cut make no line and say
  why; **Undo last split** removes one; caption, Save → the
  final line runs to the end of the video.
- Split every 1 min on a >2 min video → 0:00–1:00, 1:00–2:00,
  last partial line; split again → Replace keeps captions, Keep
  changes nothing; save → orange, Push writes the same markers.
- Mark 2 lines, caption, preview, save, practise 1→2→loop, Stop,
  deselect, long-press Line 2; leave while playing → silence;
  reopen → controllable; delete → gone after reload.
- Player fully visible in editor and practice; expand/smaller;
  editor speed starts at 1×.
- iPhone embed audibility/advance needs the device check.
