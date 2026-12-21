# Playback

**Status: Implemented** (student page and teacher practice page;
YouTube lessons share the same controls — see
[youtube lessons](youtube-lessons.md)).

## Purpose

Practise a chosen set of lines, or chosen portions of lines, on a
loop, at a chosen speed, with time to repeat after the teacher.

## The practice page (exact labels)

- Lesson title, back arrow, selected count (e.g. "2 of 2 selected"
  style count), **Select all**, **Clear all**, **Clear portions**
  (small; clears every portion back to whole lines without changing
  which lines are selected).
- Each line: tick when selected, "Line N", caption underneath when
  present (read-only), duration, a 34-bar waveform with playhead
  and trim handles, and a fixed 26px circle badge icon (play
  triangle = playing, repeat arrow = again, mic = your turn;
  no words on the line, so captions never shift or wrap; the
  words remain as aria-labels). The playing line glows and
  scrolls into view; other
  lines dim; only the playing line's long caption scrolls.
  Student practice is captions-only (number + caption) with the
  देवनागरी | English toggle (Devanagari left) under the title
  when Devanagari
  captions exist; full-song lines play their tight line wavs
  (legacy folders play segments of the original).
- Bottom bar: **Play** (reads "Playing" while playing), **Stop**,
  **Settings**. Play is disabled while playing or when nothing is
  selected; Stop is disabled when idle.

## Behaviour rules (do not lose these)

- Everything selected by default. Tap a line to deselect/reselect;
  deselected lines are skipped. Select only Line 2 → only Line 2
  plays.
- **Play plays all selected lines in order**, auto-advancing with no
  extra tap, and **always loops** back to the first selected line.
- **Portions:** drag on a line's waveform to select part of it (or
  drag the handles). Only that portion plays, then the next selected
  line. Bars outside the portion never yellow during playback.
  A too-small drag resets the line to whole. **Clear portions**
  resets all portions at once. The portion bounds hold on **every**
  repeat — loop, advance, Practice along, Repeat after teacher and
  Repeat twice, audio/full-song/YouTube: each restart begins at the
  portion start, never the line beginning (a dropped seek is caught
  and re-seeked until the clock is inside the portion).
- **Long-press** a line (~550ms hold; moving cancels, so scrolling
  and trimming are untouched): gold fill grows along the line with a
  play-triangle badge icon while holding; playback starts from that
  line, continues through the selected lines, and loops around.
  If iOS refuses the timer-fired start, the release (a fresh
  gesture) starts it.
- **Modes:** "Practice along" (no pause), "Repeat after teacher"
  (mic badge icon), "Repeat twice" (two rounds).
  **Your turn volume** slider in Playback settings (Dec 20,
  2026): 0-100%, step 5, ends "Muted" / "Same", default **0%**
  -- exactly the previous behaviour (audio/full-song: silent
  line-length pause; YouTube: same segment replayed muted,
  video only). Above 0 the same portion/segment replays at
  that percent of the line volume while she repeats -- low
  (e.g. 20%) against a quiet teacher, 100% the same volume.
  Audio, full-song and YouTube, student and teacher practice;
  persists (`localStorage.meerlyYourTurnVolume`); changing it
  during a Your turn applies live. Normal volume restored
  before the next line / again round, and on Stop,
  skip/deselect and mode switch. No pause slider. Looping in
  every mode. **iOS limitation (confirmed on device Dec 20,
  2026): iOS ignores programmatic volume for audio elements
  AND the YouTube player's `setVolume` -- only mute/unMute
  work, hardware buttons own volume -- so intermediate
  levels silently played at same volume on iPhone. The
  slider therefore snaps to step 100 (0 Muted / 100 Same)
  on iOS; other platforms keep the full range. YouTube
  volume is set before and after `unMute` and re-asserted
  after seek/play and during Your turn, since unMute/seek
  can restore the pre-mute volume elsewhere.
- **Speed:** slider 0.25×–2×, step 0.05, default 1×, applies live; tick marks labelled
  0.5× / 1× / 1.5× / 2× under the track (easy lines)
  and persists across reload. YouTube snaps to the player's own
  rates (0.25/0.5/0.75/1/1.25/1.5/1.75/2).
- Deselecting the currently playing line skips to the next selected
  line. Clear all stops playback.
- A line that fails to load shows "This line couldn't load
  (reason)" with **Retry**, is deselected, and doesn't break the
  loop. Waveform failure alone never blocks playback.
- **No silent playback failure:** a refused `play()`, a media
  error, a YouTube error, or a 3-second no-progress stall (after one automatic reload/re-prime retry) stops
  cleanly (Play resets, place kept) and shows "Couldn't play
  Line N — tap Play to try again. (reason)" — autoplay blocked /
  file couldn't load / video can't be embedded / playback
  stalled. Tap Play retries that line.

## iOS playback mechanism (why it is built this way)

- Each line has **its own media element**, **primed inside the
  Play tap** (played and paused the moment playback really begins,
  so no sound escapes). Advancing is just `play()` on an
  already-primed element.
- **Drive lines play from a blob URL, never the Drive URL:**
  Drive `alt=media` answers `Content-Disposition: attachment`,
  which iOS Safari refuses to stream into an `<audio>` element
  (Prahlada Stuti WAVs "couldn't load" although file/CORS/range
  were fine). Each Drive line is fetched **once, sequentially**
  (not preload + peaks + cache in parallel), played from the
  blob, peaks decoded from the same bytes, and that same
  response put in the audio cache. Full-song lines sharing one
  file share one download.
- **Never swap `src` on a shared element** — iPhone refuses playback
  outside a tap after the first line (this failed on a real iPhone:
  "Nope not playing the second line").
- A line counts as primed only once the start is confirmed; a
  refused prime is retried on the next tap. Stale "ended" state is
  gated per segment so repeat plays don't flash without playing.
- Realtime WebAudio is not used for playback (it can be silenced
  where a media element is not); it is used only for waveform peaks
  and the record-screen analyser.

## Acceptance checks

- 1→2 auto-advance, loop, Stop→Play again, deselect skip,
  portion-only playback, long-press from Line 2, modes + pauses,
  speed default 1× — on both pages, and after recording a new line.
- Audible iPhone playback can only be confirmed on the device;
  automated checks cover wiring and state, not sound.
