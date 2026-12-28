# Releases

One number for the student app, the teacher page and the lesson service. Every
deployment gets the next one, newest first.

## v1.10 (Dec 28, 2026)

- Teacher page: after Save the lesson stays open, to go on with it.

## v1.9 (Dec 28, 2026)

- Teacher page: saving is quicker. Lines that did not change are no longer copied again.
- Teacher page: a lesson opens on Text, and the tabs are Text, Lines, Wave.

## v1.8 (Dec 26, 2026)

- Teacher page: words in English letters can be read from a photo, screenshot or PDF.
- Teacher page: recording in Safari no longer fails after looking at Live or Preview
  (to be confirmed on an iPhone), and a refused microphone says what to do.

## v1.7 (Dec 26, 2026)

- Teacher page: lessons are saved at about the same volume. Recordings are kept as they are.
- Changes says when only the volume of a lesson changed.

## v1.6 (Dec 23, 2026)

- The student app: removed the unused Google Drive screens and code. The app looks
  and works as before.

## v1.5 (Dec 23, 2026)

- Removed the old Google Drive teacher page. Nothing in Google Drive changed.

## v1.4 (Dec 23, 2026)

- Shared pieces, so that each thing is built once: the rules of a lesson
  (`worker/rules.js`), the icons, time display and speed buttons
  (`js/shared/ui.js`) and the colours (`css/colors.css`). The student app and the
  teacher page now have the same maroon, icons and speed buttons.

## v1.3 (23 Dec 2026)

**Students**
- A long lesson shows its place and page, such as 1.2 of 1.10, in practice, in
  All Lessons and in Play all. The list of its pages has the same numbers.

## v1.2 (23 Dec 2026)

**Teachers**
- Upload one or many recordings, or record, and choose "Whole recording for now":
  no cutting and no words. It says "Not split yet" on the Edit page until the lines
  are done.

**Students**
- A whole recording opens in a simple player: slider, play, loop and speed.

## v1.1 (23 Dec 2026)

Everything since v1.0.

**Students**
- Lessons can be in folders.
- Play all goes round, also with one lesson.
- A lesson can show only some lines, such as 11-20, with their own numbers.
- A line may have no words.

**Teachers: the new teacher page**
- Live, Preview and Edit. Nothing reaches students until the owner publishes it,
  one change at a time, after seeing old and new side by side.
- This week's practice and a note.
- Add lessons by uploading one or many recordings, or by recording. Add a
  recording at the end, or record one line again.
- Cut, glue, trim pauses, loop a line, drag the blue line, tick lines that are done.
- Auto generate the words, or read them from a photo or PDF.
- Folders, search and tags. The owner can add and delete classes.
- Choose the lines students see on the Edit page.
- The page finds its newest version by itself and shows the version number.

## v1.0 (22 Dec 2026)

The student app.
