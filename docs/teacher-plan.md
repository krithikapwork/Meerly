# Teacher page: notes to plan from

**Status: first version built, not live.** The owner agreed the design; see the
[teach page](features/teach-page.md). It still needs a try with real recordings,
the online service update in [the Worker notes](../worker/README.md), and the
owner's yes before release. The rest of this page is the original planning
notes; where they differ, the teach page notes win.

## How to work with the owner

- Not technical: plain words, short answers, no jargon.
- Keep the first version to the bare minimum. Later updates should be add-ons,
  not rewrites.
- Don't add explanatory text to app screens. Say "lesson", not "sloka", since
  songs are used too.
- Never ask for keys or passcodes in chat, and never put them in this
  repository, which is public. The same goes for private class codes,
  recordings and contact details.
- Ask before deleting or replacing anything in R2. Leave Google Drive alone.
- Once the owner says the class links have been shared, ask before each
  release. Until then a tested student update may go live.

## Where things are

- **Live site:** GitHub Pages serves branch `student-r2-pilot`. Every push to it
  goes live at https://krithikapwork.github.io/Meerly/ . Start teacher work from
  that branch, not `main`, on a branch of its own.
- **Student app:** v1.0 (build 91), `js/student/`, described in
  [student view](features/student-view.md). Don't change how it behaves as part
  of the teacher work.
- **Teacher page today:** `teacher-596998.html`, `js/teacher/`,
  `js/teacher-practice/`. It still signs in with Google and pushes to Google
  Drive. It has recording, pause splitting, a line editor, captions in both
  scripts, WAV cutting and saving on the phone, which can be reused. See
  [teacher view](features/teacher-view.md) and
  [full song](features/full-song-lessons.md).
- **Storage:** private R2 bucket `meerly-lessons`, read through
  `worker/index.mjs`. The Worker only reads; nothing can publish through it yet.
  See [the Worker notes](../worker/README.md).
- **Aligner:** `aligner/`, a command-line tool that finds each line in a
  recording from its Devanagari words, even without pauses. Its model is 122 MB.
  It writes a ZIP with the files a lesson needs.

## What a published lesson looks like

    originals/...                          full recordings and teachers' notes
    backup/...                             old copies, emptied after 30 days
    lessons/<name>/001.wav, 002.wav ...    one clip per line
    lessons/<name>/captions.txt            English, one caption per line
    lessons/<name>/captions-devanagari.txt optional, same order
    lessons/<name>/lines.txt               times in the full recording
    classes/<code>/lessons.txt             lessons in this class, in order
    classes/<code>/assignment.txt          Current Lessons: name, then a range
                                           such as 1-10, repeated
    classes/<code>/version.txt             change it whenever the class or one
                                           of its lessons changes

- One lesson is stored once and can be in many classes. Changing a lesson means
  changing `version.txt` in every class that lists it.
- The student app cuts long lessons into parts of at most 12 lines by itself,
  preferring a line whose caption ends with a verse mark. The teacher does not
  need to make parts.
- A class name such as `nj-gk-level2` is stored at
  `classes/meerly-class-nj-gk-level2/`.
- Classes now: `nj-gk-level2` and `nj-god-stuti-class`.

## What the owner has asked for

1. Split recordings on the teacher page and publish them to R2, without Google
   Drive.
2. Publishing is protected by a passcode only the owner knows.
3. Accept the aligner's ZIP as well as recordings split on the page.
4. Several practice cards per class, not just one.
5. The same lesson can be used in more than one class.

## Decided while brainstorming

- Other teachers will use the page, not only the owner. It has to be as simple
  as the student app.

Suggested, not agreed: the first screen is the weekly job (open a class, choose
lessons and lines, save), with **Add a lesson** beside it.

## Suggested flow, to discuss

1. Open the teacher page and enter the passcode.
2. Add a lesson: name, recording, then the words, one line each.
3. Split into lines, listen, and fix any line that starts or ends wrongly. Or
   choose the aligner's ZIP and only check it.
4. Practise it exactly as a student would see it.
5. Publish.
6. Open a class: tick its lessons, set their order, and set the Current Lessons
   lines.

## Safeguards the design needs

- The passcode is stored as a Worker secret, checked by the Worker on every
  write, long enough that it cannot be guessed, and with repeated failures
  slowed down.
- Student class links stay read-only.
- Writing is limited to the lesson, class and original paths above, with checks
  on names, file types and sizes.
- Publish clips and words first and the class change last, so a failed upload
  never leaves students with half a lesson.
- Replacing a lesson keeps the previous copy under `backup/` for 30 days.

## Open questions for the owner

1. Other teachers will use it, so how do they get in: one passcode for
   everyone, or one per teacher or class? This also changes point 2 above, a
   passcode only the owner knows.
2. Phone or computer? Splitting is much easier on a larger screen.
3. Where should the aligner run: on a computer, with the ZIP added to the page,
   or is pause splitting on the page enough for the first version?
4. Should the page find Devanagari or English words, or will the teacher always
   paste them?
5. Do YouTube lessons need to be in the first version?
6. Can a teacher delete lessons and classes, or only hide them from a class?
7. Should the Google Drive parts be removed or left as they are for now?

## To check before building

- Changing the Worker needs Cloudflare access that can edit Workers. The saved
  access was set up for R2 storage, so it may not be enough.
- Pause splitting has not been compared with the aligner on the class's real
  recordings.

## Still waiting on the owner

- Recordings, words and practice lines for Gajendra Stuti and Bhishma Stuti, for
  `nj-god-stuti-class`.
- A teacher's check of the words in Dhyana Slokam (the Devanagari of lines 10-21
  especially) and line 4 of Deepa Jyothi Slokam.
- Results on a real iPhone: home-screen icon keeps the class, a long lesson
  plays through its parts, and the voice is soft on "Your turn".

## Agreed flow (22 December 2026)

This replaces anything above that differs. Planned only, not built yet.

- The class page has three views and opens on Live. 
  - **Live:** what students see now. Only for looking.
  - **Preview:** the same student view with the changes in place, marked New or
    Changed. Publish is here, one change at a time.
  - **Edit:** change this week's practice, add a lesson, edit a lesson. Anything
    changed has "Revert to live". A lesson that was never live has "Remove".
- Two links open the same page: one shared by all teachers, one for the owner.
  Publish works only on the owner's link, and the online service must enforce it.
- All changes go to one shared preview folder that students' links never read.
- A practice that uses an unpublished lesson waits until that lesson is published.
- "+ Add lesson" opens its own page: name, upload the recording, cuts and words, Save.
- No separate link for each teacher for now.

First version (MVP), as the owner asked:

- Start with only the owner's link, which has both Edit and Publish.
- **Weekly practice** is one editable text box with a "Note for students" box
  under it and one Save. No pickers or shortcuts. Text not saved yet is kept while
  looking at a lesson.
  - A lesson name that doesn't exist is an error: nothing is saved. Capitals don't
    matter, as in the student app.
  - Lines are "all lines" or a range. Line problems are warnings: it still saves,
    says what students will get, and Preview repeats the warning before Publish.
    Past the end is shortened, fully outside is left out, no lines means all lines.
  - The student app only reads number ranges, so "all lines" is stored as 1 to the
    last line. The student app needs no change for this.
- **Lesson list in Edit:** each row has dots to drag it, a pencil and a trash icon,
  with "+" at the bottom. Trash moves a lesson to a backup folder and it can be
  brought back; only a lesson that was never live is really deleted. The list is
  published as one change.
- **The edit lesson page** holds everything, without tabs: the sound with its cuts,
  play, loop, speed, zoom and undo; Cut, Glue, Split at pauses, Split every _ sec;
  then the lines with their words. The chosen line shows start, end and trash.
  "Words as text" opens all the words at once.
- **Live and Preview are the full student app**, with every lesson, play all and
  captions. The top says "Live view" or "Preview of proposed changes".
- Showing the note needs a small addition to the student app. It does not show
  notes today, so ask the owner before changing it.

Still to agree: words from a PDF or screenshot. Needs a real sample to test first.

Later, not in the first version: tapping lines to choose them, "Next lines".
