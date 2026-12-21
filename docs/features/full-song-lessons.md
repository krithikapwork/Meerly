# Full-song lessons

**Status: Implemented; full-recording model v45 (Dec 21, 2026).**
New lesson offers three types — **Line by line**, **YouTube
video**, **Full song** — one type per lesson, no interleaving.
New lesson name auto-fills the next unused "Lesson 1 / 2 / 3…",
editable before Create.

## Purpose

The teacher gives one full recording with a clear pause after
every line. The original is kept untouched as the source of
truth; tight line wavs are cut from it and students play those.
Captions are pasted once, one per line, and stay separate from
the times.

**No aligner model is bundled in the app.** The vedic-aligner
weights (~122MB ONNX) stay in an offline teacher-side tool
(`~/workspace/meerly-aligner`) that produces the same
`lines.txt` / `captions.txt` / `captions-devanagari.txt` / line
wavs for upload to Drive (the Prahlada path). Those files read
in the app unchanged, with no special case. On-phone splitting
is pause detection + caption count only; there is no model
download.

## Teacher flow (minimal)

1. **Upload audio** (on iPhone, Voice Memos are saved to Files
   first, then picked — the editor says so) or **● Record** the
   full song in the app.
2. **Paste captions** — one caption per line in the paste box
   (blank line = a line with no caption).
3. **Split into N lines** — the caption count is the target.
   The strongest pauses (longest quiet runs inside the voice)
   become the line breaks; weaker internal pauses stay inside
   their line. Every line is tight-trimmed to the voice with a
   small (~0.08s) cushion: **no silence at a line's start or
   end**, pauses sit between lines as gaps. If there are not
   enough clear pauses, a plain message says so with the counts
   ("Found 18 lines, 20 captions. Split or merge lines to
   fix.") and the lines found stay for fixing — never a silent
   wrong split.
4. Fix with **Merge ↑** (captions join in both scripts; the
   merged wav regenerates from the original on Save), **Split**
   (at the playhead if inside the line, else midpoint; caption
   pair stays with the first part), **Delete** (immediate +
   Undo), **▶ Hear line**, per-line caption inputs. There is
   **no manual boundary-nudging UI** — no drag cut handles, no
   nudge buttons; boundaries are shown as quiet marks only.
   The older Pauses ≥ / Every N split choices remain as an
   initial split; Save tight-trims those lines too.
5. **Save lesson** is local-first: each line wav is cut in the
   browser (16-bit PCM WAV from the decoded original; stereo
   mixed to mono) and stored on the phone like other lines.
   Unchanged lines keep their Drive wav. The original recording
   is never trimmed or altered.
6. **Push to Drive** writes the original + `lines.txt` +
   `captions.txt` (+ `captions-devanagari.txt` when present) +
   line wavs `001.wav`, `002.wav`, … Replaced/deleted line wavs
   and a legacy `000 - lines.txt` go to Drive Trash only after
   the new files are written.

Re-opening the editor re-splits fresh from the main audio;
captions (English + Devanagari + extras) are preserved by
order. Waveform with visible moving playhead/current line,
play/pause with time, speed 0.25×–2× while splitting. Opening a
full-song lesson with lines goes to the practice page (status
icons per line); **Edit lines** / pencil reopens the editor
from the original audio. The **Captions** page (paste-all +
per-line, both scripts, plain mismatch) also works for
full-song lessons from the practice page.

## Practice

The same practice page and rules as [playback](playback.md):
captions-only for students (number + caption, English |
देवनागरी toggle when Devanagari exists), waveform/portions for
the teacher, select/deselect, auto-advance, skip, loop, modes,
speed, long-press play-from-here. Students play the **line
wavs**. A legacy folder with no line wavs yet plays segments of
the full audio until the teacher opens the editor, Saves (cuts
wavs) and Pushes.

## Data

```
Meerly Lessons/<Lesson>/
  000 - full.m4a            original, untouched (ext follows upload)
  lines.txt                 times only, hundredths, gaps allowed
  captions.txt              words only, one caption per line
  captions-devanagari.txt   optional, same order
  001.wav  002.wav  …       tight line clips, no silence at ends
```

`lines.txt`:

```
Meerly full-song lesson
000 - full.m4a
0:03.24-0:07.81
0:09.10-0:14.02
```

Header, source file name, then one tight time range per line.
Caption words never live in the manifest. File order is lesson
order (a teacher reorder round-trips; rows are never
re-sorted). `captions.txt` is words only; a blank line is a
line with no caption; extra captions are kept, never dropped.

### Reading precedence (mid-migration folders)

1. `lines.txt` that parses as YouTube → YouTube lesson.
2. Numbered line wavs + full recording and/or a manifest →
   full-song lesson playing the line wavs. **Prahlada:** a
   folder with `000 - full.m4a` + old `000 - lines.txt`
   (5 verses) + `lines.txt` + `captions.txt` +
   `captions-devanagari.txt` + `001..020.wav` reads as
   **20 captioned lines playing line wavs**, never the 5-verse
   segment lesson. The teacher load keeps the full recording
   for re-splitting and captions editable in both scripts;
   Push rewrites `lines.txt`/captions and trashes the old
   `000 - lines.txt` after the successful write.
3. Full recording + manifest, no line wavs → legacy segments.
4. Legacy YouTube marker → YouTube lesson.
5. Plain numbered media → line-by-line lesson (a lone
   `000 - full.*` file is never a line).

`captions.txt` wins over legacy embedded manifest captions and
filename captions; those remain fallback only.
`captions.txt` / `captions-devanagari.txt` / `lines.txt` are
never audio lines and never guessed as the wrong type —
`lines.txt` is told apart by content (YouTube link or not).

Legacy `000 - lines.txt` (tenths, captions embedded after the
times) still reads. On Push it migrates to `lines.txt` +
`captions.txt`; the old file is trashed only after the new
write succeeds, so a failed Push keeps what students read.
A legacy segment lesson pushed before the editor has cut wavs
migrates its manifest/captions and keeps playing as segments.

On the phone (IndexedDB): full audio blob (until pushed),
line wav blobs for new/changed lines, times, both caption
scripts, manifest/caption file ids, legacy manifest id, and
the trash-after-Push queue persist across reload. The 2 GB cap
counts original + line wavs (warn 80%, block new audio at cap;
YouTube exempt).

## Verification

- Regression tests: lines.txt hundredths write/parse + legacy
  tenths/embedded, caption-count tight-trim split on synthetic
  levels (strongest pauses, mismatch counts), merge/split
  caption pairs, line wav naming + WAV header encode, Prahlada
  precedence fixture on both student code paths, migration
  trash-after-write wiring, student-bundle guard.
- Not iPhone-verified: Voice Memos → Files → pick, record,
  split quality on real pauses, audible line-wav playback,
  Drive Push file set. One consolidated device retest.
