# Class links and shared R2 lessons

Keep the R2 Standard bucket private. Disable public bucket domains and r2.dev.
The Worker accepts read requests only. Anyone who has a class link can
read all lines of each lesson listed for that class. An assignment selects
a practice range and does not restrict access within a lesson.

    originals/Prahlada/recording.m4a
    lessons/Prahlada/lines.txt
    lessons/Prahlada/captions.txt
    lessons/Prahlada/captions-devanagari.txt
    lessons/Prahlada/001.wav
    lessons/Prahlada/002.wav
    classes/<code>/lessons.txt
    classes/<code>/assignment.txt
    classes/<code>/version.txt

1. Create the private bucket named `meerly-lessons`. From this directory run
   `npx wrangler deploy` with an authorized Cloudflare account. Check the
   LESSONS binding in wrangler.toml.
2. Use a fresh aligner output directory for each lesson. Extract the ZIP
   under `lessons/<lesson name>/` or upload the output with clips inside
   wavs/. Use one layout per lesson. Remove leftover clips when replacing
   a lesson. Devanagari captions are optional. A published full recording
   must be named `000 - full.m4a`, .wav or .mp3. Keep private sources
   outside lessons/. YouTube lessons use lines.txt and captions.
3. Generate a new code per class with `openssl rand -hex 16`. Keep it out
   of Git and screenshots. Create `classes/<code>/lessons.txt` with one exact
   folder name per line in display order. Only these lessons are readable.
   An empty list permits no lessons. Deleting the list disables the link.
4. Optionally upload assignment.txt with pairs of lesson names and inclusive
   line ranges. For example, put Prahlada on line one and 1-2 on line two.
5. Set MEERLY_R2_URL in js/student/state.js to the HTTPS Worker origin.
   Publish the student app and share
   `https://krithikapwork.github.io/Meerly/?class=<code>`. Use the full link
   for home-screen installation. An empty Worker URL retains Drive mode.
   No bucket credentials belong in the app. Teacher setup is unchanged.

## Download controls

Open the home gear.
Refresh reloads the current class and assignments. Clear downloads removes
student R2 audio. Reset also removes the student playback preferences.
Both preserve the link, installed app shell, legacy Drive storage and teacher data.

The student stores up to 100 decimal MB of audio in IndexedDB, evicting the
least recently used clips first. Device quotas may be smaller. The count
includes partially downloaded lessons. Opening a different class replaces
the previous class cache. A successful library refresh prunes removed lessons.
Opening a lesson checks file versions and prunes old clips. New assignments
are checked on launch. Without internet, the last class page and lessons
opened before remain available. A disabled class is cleared from the device
at its next online launch.

To invalidate all downloads for one class, change the contents of its optional
version.txt to a new value such as a date and revision. The Worker uses the
file ETag. The next successful launch or refresh clears that class cache.
This cannot revoke files already copied or interrupt an open practice session.

## Verification

From the repo root run `node --test tests/*.test.mjs` and
`python3 tests/student_browser.py` with Chromium, Python Playwright and
ffmpeg installed. The browser uses simulated responses. Verify the actual
Worker, mobile Safari home-screen launch and playback before rollout.

### Four-digit student codes

For lessons suitable for public sharing, create a class at
`classes/meerly-class-NNNN/` using exactly four decimal digits, including
leading zeros. Use the same three metadata files as for a long link.
Students enter the digits on the home page or open `?class=NNNN`.
The prefix only adapts the folder name to the existing Worker. Anyone
can guess a code in 10,000 tries or fewer. Keep private lessons out of
these classes. Delete that folder's lessons.txt to disable future access.

A class can have a name instead of digits, such as `nj-gk-level2`, stored at
`classes/meerly-class-nj-gk-level2/`. Use 4 to 30 lowercase letters, digits
and single dashes (at most 15 if there is no dash), with at least one letter. Students may type capitals or
spaces instead. A name is as public as a four-digit code.

A short-code folder and a long-link folder have independent lesson lists,
assignments and versions, even when they share the same recordings. Update
both if both groups should see a change. The browser remembers the last
successful class on that device. Use the gear and Change class to switch.
