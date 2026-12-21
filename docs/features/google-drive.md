# Google Drive

**Status: Implemented; live sign-in test pending.** The Google
Cloud project, Drive API (confirmed enabled), restricted API key, and
OAuth web client were created Dec 19, 2026, and the keys were wired
and merged in PR #14. Do not claim Drive is connected until the
teacher iPhone sign-in test passes.

## Purpose

Drive is the shared library: the teacher writes lessons there,
students read them with a link. No Meerly server, no student
accounts, nothing of the teacher's baked into the app — anyone can
use Meerly with their own Drive folder.

## How it works

- **Students read without signing in.** They paste a folder link
  (anyone-with-the-link sharing) or open a `?folder=` link. Reads use
  the Drive API key in `config.js` against
  `drive/v3/files?q='<parent>' in parents and trashed=false`,
  `cache: "no-store"` so lessons are always latest.
- **The teacher signs in with Google** (Google Identity Services
  token client, scope `drive.file` — only files the app creates).
  The access token lives in memory only.
- On sign-in the app finds or creates a **"Meerly Lessons"** folder
  in her Drive; each subfolder is a lesson. Local-only lessons are
  kept alongside Drive lessons (matched by name, case-insensitive).
- **Local-first (Dec 19, 2026):** creating a lesson, saving a
  line / YouTube lesson / full-song lesson, editing, reordering
  and deleting all save **locally only** — never auto-push, even
  signed in. Play/cut/edit on the phone (orange ●), then explicit
  **Push to Drive** creates the folder and uploads, per type:
  line-by-line `001.wav`… + `captions.txt`; YouTube `lines.txt`
  + `captions.txt`; full-song original + `lines.txt` +
  `captions.txt` + tight line wavs — plus
  `captions-devanagari.txt` whenever Devanagari captions exist.
  Single canonical format only (Dec 21, 2026 freeze); old
  marker names are not read — folders are cleaned up once. Push renames on reorder and applies pending
  line/lesson deletes. Icons become
  ✓ after push; any later edit/reorder/delete returns to orange
  until the next push. Unsynced local lessons win over the Drive
  copy on reload/sign-in, and locally deleted lessons stay deleted
  invisibly — no row, no deleted count — applying silently on the
  next Push to Drive of any lesson. **All Drive deletes go to
  Trash** (`PATCH files/{id}` with `{trashed:true}` — lesson
  folders, line files, replaced full-song originals), never
  permanent `DELETE`; recoverable from Drive Trash for 30 days. Renaming a
  lesson is local-first too: orange until Push renames the Drive
  lesson folder (see teacher-view.md).
- **Name collisions (Dec 19, 2026):** Push never adopts or writes
  into a same-name Drive folder belonging to a different lesson.
  An unpushed local lesson matching a different Drive folder is
  flagged on load/sign-in and at Push, stays orange with a plain
  rename message, and pushes only after a rename; other lessons
  push normally. Same tracked folder id = normal update.
- Until a client ID is configured, teacher sign-in shows
  "Google sign-in isn't connected yet." and a temporary **Continue**
  opens the teacher pages with phone-only storage. Once configured,
  Continue disappears and sign-in is the only way in.
- Student connect with no API key configured is honest, not a dead
  end: "Drive isn't connected yet" (instead of "Can't open this
  folder").

## Folder layout

```
Meerly Lessons/
  Hare Rama/            (line-by-line)
    001.wav
    002.wav
    captions.txt
    captions-devanagari.txt   (optional)
  Video Lesson/         (YouTube; no clips)
    lines.txt           (link + times only, hundredths)
    captions.txt        (words only)
  Full Song/
    000 - full.m4a      (original, untouched)
    lines.txt           (times only, hundredths, gaps)
    captions.txt
    captions-devanagari.txt   (optional)
    001.wav  002.wav    (tight line clips)
```

- Folder = lesson; file number = line order; captions live in
  `captions.txt`, never in file names. Stray files are ignored. Media =
  audio/video MIME types (or known audio extension). Lists
  page at 1000 files, ordered by name. Reading precedence for
  mid-migration folders (Prahlada line wavs over old segments)
  is in [full-song-lessons](full-song-lessons.md). Files
  produced offline by the teacher's aligner tool read
  unchanged; no model is bundled in the app.
- **Reading is tolerant** (student and teacher): stray files,
  unexpected subfolders, unnumbered audio (caption = file name,
  sorted after numbered lines), missing/extra files and malformed
  manifest rows are skipped silently and whatever is usable is
  shown. A malformed/unreadable `lines.txt` falls back to the folder's
  other media (a lone `000 - full` file alone is not a line). One unreadable
  lesson folder never breaks the others; a plain empty/unreadable
  state shows only when nothing usable is found. Manifest/caption
  downloads are bounded to 4 in flight (an unbounded parallel
  burst is throttled by Drive with 403 quota/429, which in v46
  dropped every marker-only lesson — Kunti, Gajendra,
  Sudhamayee — and Prahlada's captions) and retry with backoff
  (0.5s/1.2s/2.5s, 5s per attempt — one read's whole
  retry budget fits inside the 25s connect deadline) on
  throttle/transient failures; a permission
  403 fails fast. Line-audio blob fetches retry the same way.
  A persistent download failure is a connect/read failure with
  Retry, never "No lessons in this folder"; partial loads name
  the failed lessons ("Couldn't load: Kunti Stuti") with Retry,
  loaded lessons and the Current lesson stay usable. The 25s
  connect deadline only fails the whole connect when the root
  folder was never read; after any progress it settles as a
  named partial load and the same read completes the list in
  the background. A superseded connect cancels its queued
  retries instead of starving the live connect in the gate,
  and a second Connect tap joins the running connect.
  Lesson metadata/captions are never cached on
  device — every home open reads Drive fresh (no-store).

## Configuration and security

- `config.js` (both pages): `DRIVE_API_KEY`, `CACHE_CAP_MB: 200`.
  The API key is a public browser identifier, restricted in Google
  Cloud to the Drive API and to the app's website origin — that
  restriction is what makes embedding it safe.
- `js/teacher/config.js` (teacher page only): `GOOGLE_CLIENT_ID`,
  `STORAGE_CAP_GB: 2`. The client ID is likewise a public
  identifier. **The client secret is never used, stored, or sent.**
- OAuth consent screen: External, app name Meerly. OAuth client:
  Web application, authorised JavaScript origin = the app origin,
  no redirect URIs.
- No Drive folder link is baked into the app; each user pastes their
  own. Students cannot record or write, even to their own Drive —
  the student page has no such code.
- The teacher link is unguessable and kept private; it is the only
  route to teacher pages (no `#teacher` route, no toggle on the
  student page).

## Plain-words failures

- "Couldn't reach Google. Try again." / "Sign-in didn't finish.
  Try again." / "Couldn't open your Drive. Try again."
- "Sign in to push to Drive." when saving order signed-out.
- Upload/save failures keep the phone copy and say so (see
  [youtube lessons](youtube-lessons.md)).

## Acceptance checks

- Teacher link → Sign in with Google → allow
  Drive → record/save a line (orange, phone only) → Push to Drive → it lands in "Meerly Lessons" in Drive → student view (folder connected) shows it; student view
  without the folder still shows built-in only.
- If sign-in fails, first check the Drive API is enabled in the
  Google Cloud project (confirmed enabled Dec 19, 2026).

## Sharing and student connect (implemented Dec 19, 2026)
- Teacher shares the top-level **Meerly Lessons** folder: Anyone with the link → Viewer. Students paste that folder link (gear or Connect Drive) or open a student link carrying `?folder=<id>` to auto-connect. API-key reads only work for anyone-with-link folders; an unshared folder reads as "Can't read this folder" + Retry on home (Drive folder settings show the real folder name, lessons-found count, and the full copyable folder link; no sharing helper text in the app). Home-screen install preserves the folder: the static manifest `start_url` would drop `?folder=` and home-screen storage is separate from Safari, so the page swaps in a dynamic manifest whose `start_url` carries the folder (blob manifest on iOS — if iOS ignores it, the web clip keeps the page URL including the query; service-worker-generated manifest elsewhere). A saved connected folder is used when re-adding from the plain link. Existing home-screen icons keep their old start URL: delete the icon, open the `?folder=` link in Safari, wait for lessons to load, Share → Add to Home Screen.
- Push to Drive: any unsynced teacher lesson (orange) shows **Push to Drive** (lessons list and lesson page; disabled signed-out on the list, sign-in prompt from the lesson page). Save itself never writes to Drive. After push, icons become ✓ and student view shows the lesson.

## Teacher sign-in persistence (Dec 19, 2026)
- Google access tokens live ~1 hour. The teacher page caches the
  token + expiry locally (teacher link only, never student).
  Reopening while valid goes straight to **Your lessons**; when
  expired it tries a silent refresh (empty prompt, prior consent)
  before showing sign-in; sign-in shows only when needed.
- A Drive 401 or **Sign out** (quiet, bottom of Your lessons)
  clears the cached token and returns to sign-in. A background 401
  or silent refresh never yanks her out of student view. If silent
  refresh fails, sign-in says "Sign-in expired. Sign in again."
  Note: Safari and the home-screen app keep separate local storage
  on iOS, so the cache is per context.

## Current lesson file (Dec 21, 2026)

- `assignment.txt` sits in the **Meerly Lessons root**, beside
  the lesson folders — never inside a lesson folder:

  ```
  Meerly Lessons/
    assignment.txt      (optional; current lesson(s))
    Gajendra/
      ...
  ```

  Plain-text pairs of lines: the lesson name, then a line
  range (`1-8`, or one line `5` for a single line), repeated
  for more than one current lesson (`Prahlada` / `1-10` /
  `Gajendra` / `1-4`), shown in file order. It can be
  created or edited by hand in Drive; reading tolerates
  CRLF, stray spaces/blank lines, hyphen or en dash, an
  optional "Lines" before the range, and RTF wrapping from
  a rich-text editor (TextEdit). Students read it
  with the same anyone-with-link API-key read as lessons
  (connected-folder root, or the Meerly Lessons folder one
  level down when its parent was connected); the teacher
  writes it on Push (create in root / update in place / trash
  on Clear — see [teacher view](teacher-view.md)).
  `assignment.txt` is never a lesson line and never a
  YouTube marker. Missing file or no valid entries reads as
  no current-lesson section on student home; malformed
  entries, missing lessons and ranges wholly past the
  lesson's end are skipped, valid entries still show; a
  range reaching past the end clamps. No accounts, no
  dates, nothing per-student.
