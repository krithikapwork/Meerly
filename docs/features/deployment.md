# Deployment and tests

**Status: Implemented.**

## Purpose

Ship by pull request, review the diff, merge, and GitHub Pages
serves the repo as-is. No build step, no server.

## Deployment

- GitHub Pages serves the `main` branch root. Student page:
  `index.html` at the site root. Teacher page: the separate numbered
  HTML file beside it (keep that link private).
- A merge is live in about a minute. If a phone still shows the old
  version, the service worker is serving the old shell: bump
  `CACHE` in `sw.js` (and the stylesheet `?v=` when CSS changed) in
  the same PR — network-first shell rules then pick the fix up, and
  deleting/re-adding the home-screen app clears a truly stale copy.
- Native iPhone app later: same repo/code via Capacitor
  (`index.html` stays); not started.

## Pull-request workflow

- One feature/fix per PR, branched from latest `main`, files split
  by feature so diffs stay reviewable. The teacher reviews and
  merges every PR herself.
- Every PR description states: what changed, test results, and the
  exact iPhone check to run after merging.
- Parallel PRs avoid touching the same files where possible (e.g.
  Google config vs. feature work) and mention each other.

## Tests

- Plain Node, no dependencies:
  `node --test tests/*.test.mjs`
- GitHub Actions (`.github/workflows/tests.yml`) runs the same suite
  on every pull request and on pushes to `main` (Node 20,
  `contents: read`).
- The suite encodes the regression checklist that can be verified
  without a browser/device, including: teacher filename unchanged
  and unlinked from the student page; every referenced file exists;
  student page loads no teacher files and contains no
  teacher/record/sign-in/test-mode code; all JS parses; speed
  0.25×–2× default 1× on both pages; Clear portions; Play/Stop
  disabled states; portion yellowing only inside the selection;
  back buttons; bundled Hare Rama = 2 lines; no demo wording;
  modes + long-press cue; manifests/icons; brand on home; IndexedDB
  persistence wiring; service-worker shell + version; storage meter;
  speed/mode persistence; favicon; honest Drive-not-connected;
  mobile header wrapping; Teacher view bar; view switching ×5;
  saved-state icons/legend; student always-latest; safe-area inset;
  built-in lines protected; bottom switches; student-view guard
  (Drive + built-in only); YouTube lines.txt/editor/practice/expand/
  stop-on-exit/delete; captions separate for all types, lines.txt
  hundredths + legacy migration, Prahlada precedence, Devanagari
  toggle, caption-count tight-trim split, line wav encode/merge;
  new-lesson form layout; teacher test mode
  (default off, on includes phone lessons, off/reload excludes,
  student bundle clean).
- Behavioural tests run the real guard/merge/marker code in a VM;
  the rest assert wiring and exact labels in the shipped files.

## What tests cannot prove

- Audible iPhone playback, microphone capture, YouTube embed
  behaviour on iOS, and live Google Drive sign-in/read/write need a
  real device and configured keys. Those are always reported as
  "awaiting iPhone check", never as fixed, and bundled into one
  short consolidated retest sequence per change.

## Regression discipline

- Verify every build against the full written checklist and the
  finalized design — not only the area touched. A fix for one case
  must not drop its neighbours (selection, portions, ordering,
  skipping, looping, modes, speed, long-press, repeat plays,
  play-after-record).
- Report per case: pass / fail / not testable here, and how it was
  checked. Code-reading is weaker than exercising live; say which.
