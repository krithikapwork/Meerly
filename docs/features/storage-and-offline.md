# Storage and offline

**Status: Implemented.**

## Purpose

Lessons survive reloads, the app opens offline from the home screen,
and neither the phone nor Drive fills up silently.

## Where things live

| What | Where | Notes |
| --- | --- | --- |
| Built-in Hare Rama | `assets/lessons/hare-rama/line-*.mp3` in the repo | Always present; sizes in `assets/bundled-lesson.js` |
| Teacher lessons (incl. audio blobs) | IndexedDB `meerly-teacher`, store `kv`, key `lessons` | Recordings, new lessons, deletes, reorders survive reload |
| Published lessons | Google Drive `Meerly Lessons/<Lesson>/…` | See [google drive](google-drive.md) |
| Student folder link, speed, mode, your-turn volume, caption script | `localStorage` (`meerlyFolder`, `meerlySpeed`, `meerlyMode`, `meerlyYourTurnVolume`, `meerlyCaptionScript`) | The only localStorage keys |
| App shell + bundled lesson | Service-worker cache `meerly-vNN` | Versioned; old caches deleted on activate |
| Drive line audio (student offline) | Cache `meerly-audio` | Drive lines only, capped (below) |
| Test mode, Google token, playback state | Memory only | Gone on reload, by design |

## Teacher phone storage (IndexedDB)

- Serialised per lesson: name, Drive id, bundled flag, type,
  YouTube id, `lines.txt` / legacy manifest / captions /
  Devanagari file ids, extra captions of both scripts,
  trash-after-Push queue, full-audio fields + blob; per line:
  caption pair (English + Devanagari), size, duration, file
  name, MIME type, Drive id, number, bundled flag, YouTube /
  full-song times + drive flags, segment flag, and the audio
  **blob itself** for lines not in Drive or changed since Push
  (a changed line wav keeps its old Drive id until Push
  replaces it). Blob URLs are recreated on load.
- Saving waits for the initial load, so a slow load can never
  overwrite newer work. A failed save warns in plain words:
  "Couldn't save on this phone. Keep this page open." and lines
  show the red not-saved icon.
- The built-in lesson is always restored whole: a stored snapshot
  can never drop its 2 lines; lines she recorded into it stay after
  them.
- Storage meter and 2 GB cap: see [teacher view](teacher-view.md).
  The cap is on app writes (`STORAGE_CAP_GB: 2`), warn at 80%,
  block recording at 100% (YouTube exempt).

## Student audio cache

- Only Drive lines are cached (`meerly-audio`); bundled lines are
  already in the shell cache; phone audio is never cached here.
- Cap: `CACHE_CAP_MB: 200` in `config.js`, enforced as a count of
  cached files (oldest evicted first) so thousands of lines cannot
  fill the phone.

## Service worker (`sw.js`)

- Precaches the shell: both HTML pages, both stylesheets, config,
  manifests, Mirabai, bundled lesson audio, icons, and every JS
  file. Individual precache failures are tolerated.
- **Bump `CACHE` (`meerly-vNN`) on every shipped change** so old
  shells are dropped; activate deletes every other cache. Bump the
  stylesheet `?v=` in the HTML when CSS changes.
- Fetch rules (same-origin GET only; Drive/Google always network):
  - HTML/CSS/JS: **network-first**, cache only as offline fallback
    (a stale shell must never hide a fix).
  - Bundled lesson audio: network-first, cache fallback — lessons
    are always latest, never stale.
  - Navigations: network-first, cache fallback.
  - Everything else: cache-first with background refresh.
- Registered from `js/shared/helpers.js` on both pages.

## Offline behaviour

- Home-screen app opens offline; Hare Rama plays.
- Student with a connected folder, offline: "You're offline."
  banner, built-in lesson (cached Drive audio may still play),
  no stale lesson list presented as current.
- Teacher offline: phone lessons and recording still work; Drive
  actions fail in plain words and the phone copy is kept.

## Acceptance checks

- Teacher recordings/new lessons/delete/reorder survive reload.
- Service worker caches shell + bundled lesson; both pages register;
  cache version bumped with the change.
- Storage meter counts bundled + local, MB when small.
