# Playback

What the practice screen does is in [student view](student-view.md). This is how the
sound works, and what has gone wrong before.

## Rules

- A part of a line holds on every repeat: each turn begins at the start of the part.
- Unchecking or cutting a line counts at once, also while it plays.
- No silent failure. A refused start, a file that can't be read or 3 seconds without
  progress (after one automatic retry) stops cleanly, keeps the place and says
  "Couldn't play Line N — tap Play to try again".
- A line that can't load shows **Retry** and does not stop the others.
- iPhone ignores volume set by a page, for sound and for YouTube. `views.js` makes a
  quiet copy of each line for the learner's turns; for video these turns are silent.
- Speed is 0.5× to 2× on the screen. YouTube uses the nearest speed it has.

## iOS playback mechanism (why it is built this way)

- Each line has **its own media element**, **primed inside the
  Play tap** (played and paused the moment playback really begins,
  so no sound escapes). Advancing is just `play()` on an
  already-primed element.
- Each file is read once and played from memory (`MeerlyQueueLine`).
- **Never swap `src` on a shared element** — iPhone refuses playback
  outside a tap after the first line (this failed on a real iPhone:
  "Nope not playing the second line").
- A line counts as primed only once the start is confirmed; a
  refused prime is retried on the next tap. Stale "ended" state is
  gated per segment so repeat plays don't flash without playing.
- Realtime WebAudio is not used for playback (it can be silenced
  where a media element is not); it is used only for waveform peaks.

Automated checks cover wiring, not sound: try a real iPhone.
