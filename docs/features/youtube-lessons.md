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
  never inherits a saved speed), **Mark start** / **Mark end**
  (disabled until the player is ready; Mark end also needs a start),
  a pending line note ("Line N starts at 0:42 — tap Mark end"),
  the marked lines, **Save lesson**, **Delete lesson** with inline
  confirm ("Delete this lesson?" **Delete** / **Keep**), legend at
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
  modes + repeat pauses, speed, long-press play-from-here, caption
  under the line, now-playing highlight — all as in
  [playback](playback.md).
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
  `000 - youtube.txt`, created or updated in place:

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
- Save failures are honest: "Saved on this phone. Drive didn't
  save — tap Save lesson again." / "Couldn't save. Try again."
  Save lesson is disabled until there is a video and ≥1 line.
- Teacher reorder/delete of lines rewrites the marker file on
  **Save to Drive** / delete, as with line-by-line lessons.

## Acceptance checks

- Mark 2 lines, caption, preview, save, practise 1→2→loop, Stop,
  deselect, long-press Line 2; leave while playing → silence;
  reopen → controllable; delete → gone after reload.
- Player fully visible in editor and practice; expand/smaller;
  editor speed starts at 1×.
- iPhone embed audibility/advance needs the device check.
