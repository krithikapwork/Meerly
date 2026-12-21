# Teacher view

**Status: Implemented.** Teacher link only. The teacher sees both the
student pages and the teacher pages; students never see any of this.

## Purpose

Record and organise lessons, then listen to them exactly as a student
would — on the same practice page, not a separate preview.

## Screens and exact labels

1. **Teacher sign-in** — quiet "Teacher view" label, home icon,
   Mirabai, Meerly + tagline, "Teacher", **Sign in with Google**.
   While Google keys are not configured, a quiet **Continue** button
   also opens the teacher pages (recording then stays on the phone);
   once a client ID is set, sign-in is the only way in.
   Top row: "Teacher view" left, "Switch to student view" right.
2. **Your lessons** — "Teacher view" label, home icon, Mirabai +
   Meerly + tagline, "Your lessons", **+ New lesson**, the lesson
   list (each row: name, saved-state icon, chevron; a 🗑 delete
   button on non-built-in lessons; tapping it deletes at once,
   no confirmation, and a "Deleted <name>" bar with **Undo**
   shows for 8 seconds). Below the lessons, at
   the very bottom in this order: Drive status line, saved-state
   legend, storage banner/meter, **Test mode: Off/On**.
   Top row: "Teacher view" left, **Switch to student view** right.
3. **New lesson form** (expands under + New lesson) — name input
   full-width on its own row (placeholder "Lesson name"), lesson
   type row **Line by line** / **YouTube video** / **Full song**
   (radio choice, one type per lesson), **Create** full-width
   below. Name auto-fills the next unused "Lesson N", editable. Enter also creates. The form must stay
   usable at 390px and narrower — the name field never squeezes.
4. **Inside a lesson** — the student practice page itself, plus:
   "Teacher view" label, per-line saved-state icon, drag grip,
   pencil (edit) and trash (delete at once, **Undo** bar for 8 seconds) on her own
   lines only, **Record Line N** (or **Add line** for YouTube),
   **Push to Drive** when order changed, "Switch to student view",
   legend at the bottom. Built-in lines have no grip/edit/delete.
5. **Record** — see [line-by-line lessons](line-by-line-lessons.md).
6. **YouTube editor** — see [youtube lessons](youtube-lessons.md).

## Behaviour rules

- Sign-in → all lessons first. Tapping a lesson opens it on the
  practice page; Drive lines are fetched with her sign-in first so
  they can play.
- Switching teacher ↔ student view repeatedly loses no state (current
  lesson, lessons, entered/sign-in state all preserved) and stops
  any playback, including YouTube.
- **Saved-state icons**, tiny and inline per lesson and per line:
  🔒 built-in · ✓ drive · orange ● phone only · red ● not saved.
  A lesson takes the "least saved" state of its lines (mixed lesson
  with a phone line shows orange; any not-saved line shows red).
  Legend at the very bottom of lessons, practice, record, and
  YouTube editor screens. No per-line explanatory text.
- **Drive status line** (plain words): "Drive isn't connected yet"
  (no client ID), "Not signed in to Drive — new lessons stay on this
  phone", or "Connected to Drive".
- **Storage meter**: "Storage — <used> of 2 GB", MB when small
  (starter reads ~0.4 MB), bar warns at 80% ("Storage almost full")
  and blocks recording at the 2 GB cap ("Storage full — recording
  paused"; YouTube lessons exempt). Used bytes count bundled + local
  + Drive line sizes.
- **Reorder**: drag a line's grip (or arrow keys on it); lines
  renumber in the app immediately, caption pair (English +
  Devanagari) moving with the line. Nothing is written to
  Drive on the move; **Push to Drive** then renames files to
  `001, 002, …` and rewrites `lines.txt` + captions in the new
  order. Saving without sign-in prompts sign-in ("Sign in to
  push to Drive.").
- **Captions** (quiet button in every teacher lesson): paste-all
  + per-line editing in English and Devanagari, plain mismatch
  count, Save local-first; Push writes `captions.txt` (+
  `captions-devanagari.txt` when present).
- **Delete lesson**: trash in the list or **Delete lesson** in an
  editor deletes immediately — no Delete/Keep confirmation —
  built-in never deletable. A "Deleted <name>" **Undo** bar shows
  for 8 seconds; Undo restores the lesson at its old position
  with its saved state and clears the pending-delete tombstone.
  Local-first: the Drive folder is moved to Drive Trash only on Push to Drive
  (recoverable there for 30 days, never permanently deleted)
  (silently, on the next Push of any lesson; no deleted-count row
  in the list); deletion survives reload.
- **Delete line**: trash/Delete on the line deletes immediately,
  same 8-second **Undo** bar ("Deleted Line N") restoring the
  line, its position, saved state and pending-delete tombstone;
  remaining lines renumber. Drive file moves to Trash on Push to Drive.
- **Layout (Dec 19)**: lines frame tall (many lines visible,
  scrolls between pinned header/transport); YouTube expand is a
  small ⛶ icon over the player top corner, no Expand row; no
  legend; one straight top row on every teacher-link screen:
  current view ("Teacher view" / "Student view") quiet at the
  left, Switch to student/teacher view quiet at the right, same
  baseline, flex space-between in normal flow (no brackets, no
  absolute stacking). The row reserves its strip, so headers,
  gear, back, titles, and Mirabai never sit under it. The
  standalone student page has no label or switch at all.
- **Build stamp**: tiny "Meerly v45 · Dec 21, 12:05 AM" pinned in
  the gold bottom border on every screen (student + teacher),
  visible without scrolling; a strip is reserved above it so
  pinned transport/controls never sit under it. Updated on every
  PR/deploy with the SW/script version, so Krithika can tell at a
  glance whether her phone has the latest build. (In-screen stamps
  at the end of scrollable home/settings were not seen, Dec 19.)
- Lessons, recordings, deletes, and reorders persist on the phone
  (IndexedDB) across reload, with a plain warning if saving fails:
  "Couldn't save on this phone. Keep this page open."

## Acceptance checks

- One straight top row on every teacher-link screen: label
  left, switch right, same baseline, never overlapping;
  Drive status/storage below lessons.
- Switching ×5 with no state loss; icons + legend correct per state.
- Built-in Hare Rama always whole (2 lines) in teacher view; a
  stored snapshot can never drop its lines.

## Local-first save + Push to Drive (Dec 19, 2026)
- Save (record/upload/YouTube/full song), edit, reorder and delete are local only, even signed in. Orange ● = not pushed; explicit **Push to Drive** syncs (incl. pending deletes); ✓ after push; later changes go orange again. See google-drive.md.

## Navigation (audited Dec 19, 2026)
- Teacher home is **Your lessons**. The sign-in page is only the gate
  before it and has **no Home button** (explicit **Switch to student
  view**, top-right in the view row, is the way to student view).
- Home icon on **Your lessons** → Your lessons (teacher home, never
  student view). Record Back → the lesson; YouTube editor Back →
  Your lessons; practice Back in teacher mode → Your lessons.
- Student screens in the teacher link: Lessons is student home
  (Mirabai/brand + Home icon → Lessons); practice Back → Lessons;
  settings/app-settings Back → previous screen; connect/error/empty
  Home → Lessons. No screen is a dead end.
- Your lessons layout (Dec 19, 2026): compact lesson list is the
  primary content at top (rows like student lessons); **+ New
  lesson** is a modest pill below the list; Drive note, legend,
  storage and Test mode are quiet at the very bottom; the view
  row (label left, switch right) is at the top of every
  teacher-link screen.

## Sign-in persistence + compact layout (Dec 19, 2026)
- Cached token (see google-drive.md): valid goes straight to Your
  lessons; expired tries silent refresh first; **Sign out** quiet
  at the bottom clears it. No Home button on Your lessons itself.
- New lesson auto-name: opening **+ New lesson** pre-fills the
  next unused "Lesson 1 / 2 / 3…" (like Line 1, Line 2), editable
  before Create, never a duplicate; both lesson types.
- Compact sizes (last in CSS cascade, cache-busted): lesson rows
  48px/19px (was 84px/28px base), line rows tighter, record /
  save / control buttons 46-48px (was 54-68px), Google button
  52px (was 64px), new-lesson input/create 44px.

## Rename lesson (Dec 19, 2026)
- Quiet pencil in each non-built-in lesson row (all three types;
  built-in Hare Rama locked) opens an inline name editor:
  input pre-filled and selected, **Save** / **Cancel**, Enter saves,
  Escape cancels. Empty name: "Name can't be empty." Duplicate
  (case-insensitive): "A lesson with that name already exists."
  Save disabled for empty/unchanged/duplicate.
- Local-first like everything else: new name shows at once, lesson
  goes orange ●, no Drive write on rename even signed in.
  **Push to Drive** renames the Drive lesson folder (PATCH name)
  before any type-specific save, then ✓. The last-pushed folder
  name (`driveName`) persists on the phone, so a rename survives
  reload and a Drive reload never resurrects the old name.

## Duplicate names + offline conflicts (Dec 19, 2026)
- One name, one lesson: **Create** blocks a name that matches any
  existing local or Drive lesson (trimmed, case-insensitive) —
  Create disabled with "A lesson with that name already exists.",
  same check as rename.
- Offline-created lessons that collide with a different Drive
  lesson are detected on Drive load/sign-in and at **Push to
  Drive**: never silently merged or overwritten. Both stay
  visible; the local one stays orange ● with "<name> already
  exists in Drive. Rename this lesson to push it." Other lessons
  push normally; renaming via the pencil clears the conflict and
  Push then creates its own folder. A lesson already tracked to
  its Drive folder (same folder id) updates normally.

## Current lesson (Dec 21, 2026)

- On **Your lessons**, below the lesson list and **+ New
  lesson**, a quiet **Current lesson** button (it carries the
  current value, e.g. "Current lesson · Gajendra · Lines
  1–8") opens a small panel: lesson picker (lessons with
  lines, with line counts), **Lines** from–to number fields,
  **Save**, **Clear**, and — only while a change is pending —
  **Push to Drive**. Status/helper words sit at the bottom of
  the panel; the top of the screen stays clean.
- **Save** and **Clear** are local-first on this phone
  (`localStorage.meerlyAssignment`), even signed in; nothing
  is written to Drive. The range clamps to the lesson's line
  count on Save; an impossible range disables Save with a
  plain line-count note. **Push to Drive** writes
  `assignment.txt` (lesson name, then `1-8`) in the Meerly
  Lessons root folder — creating it, or updating it in place;
  hand-made duplicates are trashed only after the kept file
  is written. Clear + Push trashes `assignment.txt`
  (recoverable, never a permanent delete). Pushing any lesson
  also flushes a pending current-lesson change, after that
  lesson's own files are safely in Drive; a failed lesson
  Push never writes it, and a failed assignment write stays
  queued ("Not pushed yet") for the next Push.
- The existing `assignment.txt` is read back into the panel
  whenever Drive connects, so a file edited by hand in Drive
  shows here; a pending local Save/Clear wins over the Drive
  copy until Push (only the Drive file id refreshes). A
  malformed Drive file reads as no current lesson, with a
  plain note; Save replaces it, Clear + Push trashes it.
  Renaming the assigned lesson updates the assignment (and
  marks it pending); deleting it clears it locally, and Undo
  restores both. The panel edits one assignment and Push
  writes a single-entry `assignment.txt`; more than one
  current lesson is a Drive-file edit (repeat the
  name/range pair — see [student view](student-view.md)),
  and reading a multi-entry file back shows its first entry
  in the panel, so a panel Save + Push replaces the file
  with that single entry. Same for all students; no
  accounts, no dates. Student view shows the card exactly as
  students see it (see [student view](student-view.md)).
