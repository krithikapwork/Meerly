# Meerly: how it works

**More than just practice.** A phone-first web app for practising a sloka or a
song one line at a time: hear a line, repeat it, loop the lines you choose.

| Part | Notes |
| --- | --- |
| Student app | [student view](features/student-view.md), [playback](features/playback.md) |
| Teacher page | [teacher page](features/teach-page.md), [the plan](teacher-plan.md) |
| Lesson service | [Worker notes](../worker/README.md) |
| Releases | [releases](releases.md) |

Where each file is: [README](../README.md).

## The files of a lesson

Lessons are in private storage. Students read them through the lesson service,
which needs their class code. A lesson is one of these:

| Kind | Files |
| --- | --- |
| Split into lines | `001.wav`, `002.wav`... one for each line |
| Not split yet | `000 - full.m4a` (or mp3, wav), with `not split yet` in `lines.txt` |
| Parts of a full recording | `000 - full.m4a` and the times in `lines.txt` |
| Video | a YouTube link and the times in `lines.txt` |

- `captions.txt` has the words, one row for each line. An empty row is a line with
  no words. `captions-devanagari.txt` is the same in Devanagari.
- `lines.txt` has a title, the name of the full recording or the video link, then
  what applies: `from line 11`, `not split yet`, times like `0:03.24-0:07.81`. Rows
  keep their order. The rules are in `worker/rules.js`.
- A class has `lessons.txt` (its lessons, with folders as `# Name`) and
  `assignment.txt` (this week's practice: a lesson name, then lines like `1-8`).

## On the phone

- Lists and words are read fresh when there is internet. The last copy is used
  without internet.
- Sound that was played is kept, up to 100 MB for one class (`downloads.js`).
- `sw.js` keeps the app itself, so it opens without internet.
- The home-screen icon opens the class it was made with.

## Rules that must never regress

1. Checked lines play in order, with no extra tap between them. Unchecked lines do
   not play. A line cut short plays only that part.
2. Each line has its own sound player, prepared inside the tap. Never change what a
   shared player plays: iPhone then refuses to play after the first line.
3. The student app is read-only and has no teacher, recording or sign-in code.
4. Nothing reaches students until the owner publishes it.
5. Few words on the screens. Every button works, or looks switched off.
