# Teach page

`teach.html`, `js/teach/`, `css/teach.css` and `worker/teacher.mjs`. It shares
only `js/shared/helpers.js` with the other pages. The older Google Drive
teacher page is separate and unchanged.

## Screens

- **Home:** this week's practice for each class, Add lesson, unfinished lessons
  on this device, and published lessons (tap to change one).
- **Practice:** the class's assignment text in a box. Tap a lesson to add it.
  Next lines turns 1-10 into 11-20. Save names every mistake first, because the
  student app silently skips what it can't match. A new lesson also joins the
  class.
- **The lesson:** Wave and Lines are two views of the same work, over the same
  controls: play, scissors, glue, split at pauses, split every few seconds,
  speed, remove silences.
  - **Wave** is the picture. Drag to move the blue cursor. The gold outline
    marks the red line glue will use. X leaves a piece out, + puts it back.
  - **Lines** has each line's words, start and end times with - and + (a tenth
    of a second), and a trash icon. Rows pasted into line 1 go one to each
    line. Enter moves the rest down, also in the middle of a word.

Play goes on from the cursor. The button on a line repeats that line. Changing
one line does not stop another from playing. Work is saved on the device after
every change; Save only confirms it.

## Rules worth knowing

- Split at pauses uses the number of pasted rows, so a short breath inside a
  line is ignored.
- Both split buttons work from the cursor on. Lines before it and left out
  pieces stay; the line under the cursor and everything after are split again.
- X in Wave keeps all words, which move up. The trash icon in Lines removes the
  line's words too.
- Remove silences drops quiet spells of 0.3 seconds or more from every clip.
  The recording and the times are unchanged, so it can be switched off again.
  `lines.txt` ends with "Silences removed", which the student app ignores.
- Cutting into 2 parts is offered for recordings over 10 minutes. A part is only
  for the teacher. Students see one lesson. Parts can be
  published from the first onward once every line has words.
- Unfinished work is kept in this browser only (IndexedDB `meerlyTeach`).
- Clips are cut from the recording at publishing time: 24 kHz mono WAV.
- A lesson without its full recording online opens from its clips instead.
- Video lessons cannot be changed here yet.

## Left for later

Recording on the page, the aligner's ZIP, a link for each teacher, new classes,
taking a lesson out of a class.
