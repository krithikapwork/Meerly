# Student view

**Status: Implemented.** This is `index.html`, and the same pages
inside the teacher link when switched to student view.

## Purpose

A student opens the link, connects the lessons folder the teacher
gave them (once), and practises. No sign-in, no recording, no teacher
controls — and none of that code is even shipped on this page.

## Screens and exact labels

1. **First launch** — Mirabai medallion, "Where are your lessons?",
   a link field (placeholder `drive.google.com/…`), **Paste**,
   **Connect** (disabled until the field has text). In the teacher
   link only, one top row: "Student view" left, "Switch to teacher view" right.
2. **Lessons** (home) — Mirabai + Meerly + tagline, "Lessons", gear
   icon (app settings), the lesson list (name + chevron), built-in
   Hare Rama first, Drive lessons after it. Offline banner when
   offline: "You're offline."
3. **Practice** — back arrow, lesson title, selected count,
   **Select all** / **Clear all** / **Clear portions**, the lines
   (see [playback](playback.md)), bottom bar **Play** / **Stop** /
   **Settings**.
4. **Playback settings** — "Playback settings", **Speed** slider
   0.25×–2× (default 1×, ends labelled "0.25× slow" / "2× fast"),
   **Play mode**: "Practice along", "Repeat after teacher",
   "Repeat twice", **Your turn volume** slider 0-100%
   (default 0% muted, ends "Muted" / "Same"), **Done**. Back returns to the lesson; playback
   keeps going while settings change.
5. **Drive folder** (gear) — "Drive folder", the connected
   folder name with a "Connected" pill only after the folder was
   actually read, the folder link field (empty and directly pasteable
   when not connected — no **Change folder** tap needed first; when
   connected the full Drive folder link is shown editable/copyable
   (even when connected via `?folder=<id>`) and tapping it selects it so
   paste replaces it), **Connect** / **Save folder**, **Disconnect**
   (only when a folder is saved; two taps — **Disconnect** →
   **Disconnect?** — clears the saved link, returns to built-in
   lessons with **Connect Drive** back on home, status reset),
   **Done**.
6. **Can't open this folder** — "Can't open this folder", **Retry**
   (disabled with no previous link), **Change folder**.
7. **No lessons yet** — Mirabai medallion, "No lessons yet", gear.

## Behaviour rules

- The built-in Hare Rama lesson (2 lines) is always present, with or
  without a connected folder, online or offline.
- Connecting: paste a Drive folder link (or open the page with
  `?folder=<id-or-link>` for one-tap connect). The link is remembered
  in `localStorage.meerlyFolder`; on later visits the folder loads
  automatically. Reading needs no Google sign-in — only the Drive
  API key in `config.js`.
- **Always latest.** Every entry to student home refetches the Drive
  folder fresh (`cache: "no-store"`). There is no cached-list
  fallback: if the latest can't load, the student sees built-in only
  (plus the offline banner when offline), never a stale list.
- **Only Drive + built-in.** A guard (`studentLessons`) drops every
  line that is neither built-in nor carrying a Drive file id, and
  drops lessons left empty — so phone-saved lessons/lines can never
  reach student view. The one exception is teacher
  [test mode](test-mode.md), teacher link only.
- If the folder contains subfolders, each subfolder is a lesson; if
  it contains files directly, they form one lesson named "Lessons".
  Stray non-media files are ignored. Lesson type is read by
  precedence (see [full-song lessons](full-song-lessons.md)):
  `lines.txt` with a YouTube link is a YouTube lesson; numbered
  line wavs + full recording/manifest is a full-song lesson
  playing the line wavs (Prahlada: 20 wavs win over the old
  5-verse `000 - lines.txt`); full + manifest alone is legacy
  segments; a legacy `<Lesson>.txt` / `000 - youtube.txt`
  marker is a YouTube lesson; plain media is line-by-line.
- Line order comes from plain numbered file names (`001.wav`,
  `002.wav`) and manifest file order; captions come from
  `captions.txt` (words only, one per line, blank = no
  caption) for every type, with legacy embedded/filename
  captions as fallback only. Unnumbered media sorts last.
  `captions.txt` / `captions-devanagari.txt` / `lines.txt` are
  never audio lines.
- **देवनागरी | English toggle** (Devanagari left, English
  right): when `captions-devanagari.txt`
  has captions, a quiet pill toggle sits under the lesson
  title (student page and student view in the teacher link;
  the teacher's own waveform page stays English). Default
  Devanagari selected on open (v50); tapping English is remembered (`localStorage`
  `meerlyCaptionScript`); a lesson without Devanagari shows no
  toggle and English regardless of the stored choice. A
  missing/blank Devanagari line falls back to the English
  caption if present, else the number alone. Select,
  highlight and long-press work the same in both scripts —
  only the caption text swaps.
- **Captions-only is the default (Dec 20, 2026).** Student
  practice only (standalone student page and student view inside
  the teacher link; the teacher's own lesson page keeps waveform
  and portions), for **every** lesson — line-by-line, YouTube
  (player stays large on top, captions below), full-song, and
  built-in Hare Rama. Each line shows just a small number and its
  caption — no line box, no waveform, no "Line N", no duration.
  A long caption wraps, the number stays at the top of its block,
  the next numbered caption follows after the wrapped rows, and
  the playing / Your-turn highlight covers the whole block. An
  empty caption shows just its number (a filename-only number
  like `002` counts as empty, never shown as caption text).
  Tap toggles selection, long-press plays from there. Play / Stop /
  Settings, select count, Select all / Clear all, modes, speed,
  Your-turn volume, auto-advance and looping are unchanged;
  Clear portions is hidden in student view (no portion UI there).
- Speed slider (0.25x-2x, default 1x) has tick marks labelled
  0.5x / 1x / 1.5x / 2x under the track. Speed, play mode and
  Your turn volume persist across reload
  (`localStorage.meerlySpeed`, `localStorage.meerlyMode`,
  `localStorage.meerlyYourTurnVolume`).
- Back goes one step back (practice → Lessons, settings → lesson,
  app settings → where you came from). No dead ends.

## Data

- `localStorage`: `meerlyFolder`, `meerlySpeed`, `meerlyMode`,
  `meerlyYourTurnVolume`, `meerlyCaptionScript` only.
- Drive audio is cached for offline practice (see
  [storage and offline](storage-and-offline.md)); phone audio never is.

## Acceptance checks

- Student files contain no MediaRecorder, getUserMedia, OAuth,
  sign-in, record, or teacher code (the mode name "Repeat after
  teacher" excepted), and load no teacher files.
- Phone-only lesson and phone line added to Hare Rama never appear;
  Drive + built-in always do.
- Latest-fetch and offline behaviour as above.

## Connect Drive home (implemented Dec 19, 2026)
- First-load home (Mirabai + Meerly + tagline + Lessons) shows a clear **Connect Drive** button when no folder is connected; it disappears once the folder is read successfully. The gear remains to change folder.
- A student link with `?folder=<folder-id>` auto-connects on open, no pasting.
- Exact home sequence: tap Meerly, built-in Hare Rama shows instantly, quiet "Connecting to Drive…" under Lessons while the folder reads in the background, then Drive lessons appear and the progress line disappears. First paint never waits on Drive.
- Honest status: "Connected" shows only after the folder was actually read. Distinct short home lines + **Retry**: empty folder "This folder is empty"; items but no lessons "No lessons in this folder"; can't read / not shared "Can't read this folder"; network "Couldn't connect to Drive". Retry visibly re-reads: "Connecting to Drive…" is held long enough to see and Retry is disabled while connecting. No instruction paragraph or sharing helper text anywhere in the app.
- Home reads the ROOT LIST ONLY (v49): lesson folder names + `assignment.txt` (2 reads; the parent shape — connected folder, then Meerly Lessons, then lessons — lists Meerly Lessons as the root). No folder-meta, per-lesson, caption, or marker downloads at home, so a throttled connection cannot hold home hostage. The assignment read fills the Current lesson card when it lands; it never blocks home. Opening a lesson lazily loads its folder, `lines.txt`, and captions with a plain "Loading <name>…" state; failure shows "Couldn't load <name>" + Retry on that lesson only, home and other lessons intact; an empty/malformed lesson shows "No lines in this lesson yet". A loaded lesson is kept in memory for the session; a fresh connect re-reads Drive (no lesson caching on the phone). Cached folder state (empty/no-lessons/error) is never restored as current truth on reopen — only the folder name is. Disconnecting during a connect cancels that read. Every fetch deadline covers the response body, with a 25s overall connect deadline for the root read: Connecting always ends in lessons or the plain failure + Retry, never an infinite spinner.
- The teacher must share **Meerly Lessons** in Drive as Anyone with the link → Viewer; students get only that folder link, never the whole Drive.

- The Drive folder card shows the connected folder name when known (cached, or "Meerly Lessons" in the parent shape; otherwise "Drive folder" — home does not spend a read on the name) and a detail line: lessons found count, or the empty / no-lessons / can't-read state. **Disconnect** sits inline in that connected row, not as a separate button.
- Disconnect (Dec 19, 2026): gear → **Disconnect** → **Disconnect?**
  forgets the folder on this phone only (Drive files untouched);
  home shows built-in Hare Rama + **Connect Drive** again.
- First-time paste: opening Drive folder / Connect Drive with no
  folder connected shows an empty, editable link field — paste
  immediately, then **Connect**.
- Navigation audit (Dec 19, 2026): Lessons is home (Mirabai/brand)
  with **no Home button on home itself** (no dead tap); gear opens **Drive folder**. Home/back/gear icons are one size (44px, 22px glyph) on one baseline on every screen. Practice Back → Lessons;
  playback settings Back → practice; app settings Back/Done →
  where it was opened from; connect Back → previous; folder-error
  Back → previous; empty Home → Lessons. No dead ends.

## Current lesson (Dec 21, 2026)

- Current lesson(s) for everyone, read from `assignment.txt`
  in the root of the connected folder (the Meerly Lessons
  folder itself, or that folder one level down when its
  parent was connected) — never inside a lesson folder.
  Plain text pairs of lines: lesson name, then a line range
  (`1-8`, or one line `5`), repeated for more than one
  current lesson, e.g. `Prahlada` / `1-10` / `Gajendra` /
  `1-4`. No accounts, no dates. Reading is tolerant (CRLF,
  stray spaces/blank lines, hyphen or en dash, optional
  "Lines" before the range, RTF wrapping from a rich-text
  editor such as TextEdit) so the file can be edited by
  hand in Drive.
- When entries resolve, home shows a **Current lesson**
  section first ("**Current Lessons**" when more than one),
  library after it: one row per assignment in file order,
  "<lesson> · Lines 1–8" (or "Line 5"), the first caption of
  the range as a snippet (in the student's chosen script;
  blank caption = no snippet), and a **Practice** button
  per row. Practice opens **scoped practice**:
  only lines 1–8 are shown (original line numbers kept, so
  teacher and student refer to the same numbers), every other
  line hidden entirely — not rendered, loaded or played.
  Within scope select/deselect, select/clear all (count is
  scoped), portions, modes, speed, long-press and the
  Devanagari toggle behave exactly as usual, for line-by-line,
  full-song and YouTube lessons alike. Back returns home;
  opening the same lesson from the library shows all lines,
  everything selected, unscoped.
- No `assignment.txt`, no valid entries (malformed entries,
  lessons not on home, ranges wholly past the lesson's end
  are each skipped plainly; valid entries still show), or a
  failed download: no section, home exactly as before,
  never an error.
  A range reaching past the end clamps to the lesson's lines.
  The card is read fresh with the folder on every home entry
  (always-latest rule); disconnecting removes it. Student
  view inside the teacher link shows the same card (test mode
  resolves it against the preview lessons). The student page
  is read-only here: no assignment controls or writing code.

## One practice screen (R2 student app, v84)

Replaces List / Focus, previous / next, line selection and separate play
mode settings in the R2 student app. The teacher link is unchanged.

- **Practice** on a home card shows only the assigned lines. A lesson from
  the full library shows every line.
- Three choices on the screen: **Repeat twice** after the teacher (default),
  **Repeat once**, **Recite along**. Remembered on the device.
- **Play** goes through every line shown, then starts again.
- **Tap any line** to hear it. It is checked and loops until another line is
  tapped. A tap always means "play this line"; only check boxes add lines.
- **Check boxes** choose one line, or a few in a row, to loop. Checked
  lines are framed as one block and the button reads "Loop lines 1–3".
  Nothing checked plays every line. Checking a line stretches the block to
  it, filling gaps. Unchecking the first line drops only that line;
  unchecking another drops it and those after it. Checking never starts or
  interrupts sound: a playing line finishes its turns, then the block plays.
  Tapping the words of a line in the block starts there; tapping a line
  outside it checks and loops that line instead.
- **A lesson opens with every line shown already checked**, framed, and the
  button reads "Loop lines 1–7", so it covers the whole assignment. Tapping a line then narrows the choice to that line.
- **Box above line 1**: "Select all" goes back to every line; when all are
  checked it reads "Clear all". With nothing checked, Play still plays all.
- **New releases** load by themselves: Meerly checks when it opens, comes back
  into view or returns to home, and reloads only on a quiet home page.
- **About Meerly** ends Settings with the version and class, and points
  questions to the class WhatsApp group. No contact details are published.
- The class name shows under Meerly on home and in Settings. Private link
  codes are never shown.
- **Current Lessons** on home lists the practice cards; the whole row opens
  one with only its set lines. **All Lessons** below opens every line.
- More than three current lessons show as the first three and **Show more**.
- **Long slokas in sections:** when `assignment.txt` lists the same lesson
  several times in a row with different ranges, home shows one row
  ("10 parts"). Each range is its own page, with "Repeating part 2 of 10" under the name.
- **Home icon** returns to the home page. **Arrows either side of the name**
  open the previous and next sloka in the list it was opened from (Current
  lessons or All Lessons), going round at the ends.
- **Loop icon** beside Play: on, this lesson repeats; off, every
  lesson in the list it was opened from plays once in turn, round and round
  ("Playing 2 of 4"). A lesson opened by its name starts with it on.
  The arrows leave it as it is. Choosing
  lines turns it on, and the name line says which repeat. Turning it off
  plays on past them, and a tapped line then plays on from there.
- **At most 12 lines on a card.** A longer lesson, or a longer assigned
  range, becomes parts. A part ends where a sloka ends (its caption finishes
  with `॥` or `||`), or else parts are of even size. In All Lessons, tapping
  a long lesson lists its parts; the arrows and Play all go through them.
- **Loading:** three clips at a time, starting with the line that was tapped,
  which plays by itself once it is ready.
- **Play all** beside Current Lessons and All Lessons on home starts at the
  first lesson with the loop icon off. Videos are passed over, since they
  cannot start by themselves. For iOS, the tap prepares players for every
  lesson, and the quiet voice for the learner's turns.
- **Short waveform** under the active line (playing or last tapped, the
  first line on opening) and under any line cut short: drag either end to practise part of
  that line. Every turn uses the same part, also when changed while
  playing. The ends snap back to the whole line. Parts reset when the
  lesson is reopened.
- **Clear portions** appears beside the box above line 1 while any line is
  cut short, and returns every line to full length. Checks stay as they are.
- PCM16 WAV clips show their real waveform. YouTube, compressed audio and
  segments of a full recording show a plain bar with the same handles.
- The line being played is shown in larger text. There is no practice
  settings page: speed is beside Play and **अ | En** beside the title.
- **Without internet**, the class page, cards and any lesson opened before
  still open, with the audio that finished downloading. Home says "No
  internet" with **Retry**, and reloads itself when the connection returns.
  Lists and captions are always read fresh when online.
- **Voice during "Your turn"** is set behind the home gear: Off, Soft
  (default), Medium or Loud. Saved on the device. YouTube lessons on iPhone
  are always silent in these turns, because iOS does not allow the change.
- Code: `practice-lines.js`, `views.js`, `downloads.js`, `lessons-drive.js`.
