# Teach page

`teach.html`, `preview.html`, `js/teach/`, `css/teach.css` and
`worker/teacher.mjs`. It shares `worker/rules.js`, `js/shared/ui.js`,
`css/colors.css` and `js/shared/helpers.js` with the other
pages.

## Screens

Nothing saved here reaches students until the owner publishes it.

- **Live** and **Preview** are the student app itself, unchanged, in a frame
  (`preview.html`). Live has what students have, Preview has every waiting change
  in place. The frame keeps its own settings and downloads, so looking never
  changes the student app on the same device. Leaving a view stops its sound.
- **Changes** (in Preview) lists what is waiting. With the owner's passcode each
  has Publish, one at a time. A practice waits for
  a lesson, or lines, that are not live yet. A lesson that loses lines students
  practise now waits for the practice. Each change also has Revert to live. A lesson's
  name or a changed line opens it in the editor, and Back returns to Changes.
  Above Publish it shows what is different from live (`js/teach/compare.js`):
  the practice, note and list row by row; for a lesson, the words side by side
  (lines matched by their words, red removed, green new, yellow moved to a line
  close by, unchanged lines folded) and then the lines whose sound changed, with
  Play old and Play new. Sound is compared by the line's times when both
  versions come from the same recording, otherwise by reading both clips.
- **Edit** has this week's practice as text, a note for students, the lesson
  list (dots move, pencil edits, trash moves to the backup folder, + adds) and
  unfinished work on this device. Whatever changed has Revert to live.
  A wrong lesson name is an error and nothing is saved. Wrong lines only warn.
  "all lines" is saved as 1 to the last line.
- The student app does not show the note yet.
- **The lesson:** three views of the same work, over the same Play all,
  Loop line and speed (0.5 to 2, a quarter at a time).
  - **Wave** is the picture, with scissors, glue and Split. Drag to
    move the blue cursor. The gold outline marks the red line glue will use. X
    leaves a piece out, + puts it back.
  - **Lines** has each line's words, - and + for its start and end (a tenth of a
    second), its own scissors and a trash icon. The
    sparkle in a line's box writes its words again, only in the script on the
    screen. Trim pauses takes the silence off both ends of every line. Glue sits between two lines.
    The check beside a line's number is the teacher's own mark that the line is done. It is
    kept in `notes.json`, students never see it, and it goes away when the line is cut, glued,
    recorded again or gets new words from Auto generate. The line you are on shows its sound, with a blue line to drag to where you want to cut.
    Enter moves the rest down, also in the middle of a word.
  - **Text** is all the words in one box, a row for each line. It never moves a
    cut. The sparkle in its corner asks which
    lines: empty ones (both scripts), or this one, some or all (the script on the
    screen, after a warning when words would be replaced).

**Recording** (`js/teach/recorder.js`): + offers Upload or Record. A new lesson is
stored on the device every 3 seconds while it is recorded, so a closed page loses
little, and is then split at its pauses. The microphone on a line records only that
line, evens out its loudness and plays it before Keep. It then turns gold and says
New, with Back to original. The browser's own noise clean-up is off because it is
made for calls. Not yet tried on a real iPhone.

**Words from a photo or PDF** (`js/teach/reader.js`, the camera in Text): choose, set
the frame, Read, check against the picture above the words (tap it for bigger
letters), Use these words. More pages can be added. `page.js` removes
shade, levels the rows of a bent page and scales the letters; `reader-worker.js` runs
Tesseract with its Devanagari letters (Apache 2.0), all on the device. On two real
photos of a book 2 to 4 letters in 100 were wrong, mostly under the shine of a lamp.
It reads Devanagari, and writes the English from it, or English letters, and leaves the
Devanagari as it is. On a page with both it takes the script of the Text tab. The first time it downloads
about 22 MB. Not yet tried on a real iPhone.

After Auto generate replaces words, those lines are green and say what they were,
until the next change. If it hears the same words it says so.

**Auto generate** makes a first draft for lines without words, in
both scripts, on the teacher's own device. The model is Vakyansh Sanskrit
(sam_60, MIT licence); `js/teach/writer.js` turns its Devanagari into the plain
English spelling. On Dhyana Slokam about 1 letter in 10 was wrong and many words
were joined, so every line needs checking. Its files, about 140 MB, come from
`models/` in the private storage once and stay on the device. Not yet tried on
a real phone.

Play all goes on from the cursor or line and starts again after the last line.
Only what the lines hold is heard; pauses and pieces that are left out are
skipped, and grey in Wave. Loop line, or the button on a line, repeats one line.
Changing one line does not stop another from playing. Work is saved
on the device after every change; Save sends the lesson to the
preview and keeps it open.

## Rules worth knowing

- Rows of words go to lines in order. Rows without a cut wait in the last line
  and move on as it is cut. Blank rows are ignored.
- From # to the end of a row is a note for teachers. A row that is only a note is
  not counted. Notes are published to `originals/<lesson>/notes.json`, never to
  the folder students read, and return when the lesson is opened again.
- A line without words between others is held by a zero-width space in the text.
- Split at pauses uses the number of pasted rows, so a short breath inside a
  line is ignored.
- Split (at pauses, or every so many seconds) works from the cursor on. Lines before it and left out
  pieces stay; the line under the cursor and everything after are split again.
- X in Wave keeps all words, which move up. The trash icon in Lines removes the
  line's words too.
- Splitting takes the silence off both ends of a line and never makes a line
  out of silence or a click. A pause in the middle of a line stays.
- Cutting into 2 parts is offered for recordings over 10 minutes. A part is only
  for the teacher. Students see one lesson. Parts can be
  published from the first onward. A line may have no words: it is blank for students.
- Signing in lasts 7 days on a device (`localStorage`), or until Sign out in Edit.
  Changing the passcode in Cloudflare ends it everywhere.
- Unfinished work is kept in this browser only (IndexedDB `meerlyTeach`).
- Save uploads only clips that differ from what was opened (`x.base` in app.js).
  The Worker leaves the rest in place, or copies what moved, by its etag; if one
  changed meanwhile, everything is sent. A save without changes does nothing.
- A line recorded again keeps its place in the original (`s`, `e`) and gets `t`, the
  part of `take-<id>.wav` it uses; see `T.modified` in core.js. The full recording
  never changes. `modified.json` lists these lines. A lesson without a full recording
  keeps the old clip as `original-<id>.wav`. `lines.txt` has the length of the new
  take, because the student app shows it. Such a line can be trimmed and deleted, but
  not cut or glued until it is back to the original.
- Clips are cut from the recording at publishing time: 24 kHz mono WAV.
- A lesson without its full recording online opens from its clips instead.
- **Volume:** iPhone ignores volume set by a page, so it is in the clips. `T.volumes` in
  core.js turns a lesson up or down as one; a line more than 3 dB from the others is
  brought closer. `T.louder` eases peaks. Recordings and takes in `originals/` stay as
  they are; `notes.json` (fifth item) has the dB of each clip. A clip is sent again when
  its volume is more than 1 dB off. A whole recording is sent as an evened wav, up to
  about 8 minutes; a longer one keeps its volume until it is split.
- Video lessons cannot be changed here yet.

## Left for later

Pictures for lessons, the aligner's ZIP, a link for each teacher, renaming a class.

**Folders and tags.** Each class arranges its own lessons in folders (Edit, Lessons):
drag by the dots, rename, delete (its lessons stay). + Add lesson offers the lessons
tagged for this class first, and searches all by name or tag; lessons are shared,
never copied. "GK Level 2" fits the class `nj-gk-level2`. Folder changes wait in
Preview like the rest of the list; tags work at once and students never see them.
Students tap a folder to open it; empty ones are hidden.

**Students see** (under each lesson's name in Edit, and on top of Lines) takes the lines
students get, such as `1-10` or `11-20`. The others stay in the editor, greyed out.
Lines after the last one may be unfinished: their places and words are kept in
`notes.json`, their sound only in the full recording under `originals/`, so nothing about
them reaches students. Lines before the first one are published with the lesson, and
`from line 11` in `lines.txt` tells the student app where to start, so every line keeps
its number. `shown.json` in the bucket holds `{lesson: {from, total}}` for this page.

**Whole recording for now** (asked after Upload or Record, with the names) saves a
lesson without lines or words: the recording under `originals/`, a copy of it as
`000 - full.m4a` (mp3, wav) in the lesson, and `not split yet` in `lines.txt`.
Other formats and recordings made on the page become wav. It says **Not split yet**
in Edit; the pencil opens it as a new recording, and saving its lines replaces the
copy. Its practice is saved as lines 1-200, which means all, so it stays right after
the split.

**+ Add recording** (under the last line) puts more sound behind the lesson: one or
several files, or a new recording. Old and new become a new full recording, the old file
is never touched, and unchanged lines keep their clips. The new lines are split at pauses
and stay hidden until **Students see** is changed. One Undo takes them away again.

**Several files at once** in Upload make one lesson per file, named after it. They wait
under On this device until each is opened and saved.

**New class** (in the class drop-down, owner only) makes an empty class at once, under the name students
type to join. It never takes over a name that is in use. **Delete this class** is
beside it: after typing the name, the class and its waiting changes go to `backup/`
at once, and the lessons stay.

**Releasing:** run `node tools/teach-version.mjs` after any change to the page. On
opening, the page looks for a newer version and loads it once.
