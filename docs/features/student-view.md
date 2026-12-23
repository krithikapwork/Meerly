# Student view

`index.html`: a home page and one practice screen, used for this week's practice,
All Lessons and Play all. The teacher page shows this same app as Live and Preview.
Lines are captions-only by default: number and words.

- **Practice** on a home card shows only the assigned lines. A lesson from
  the full library shows every line.
- Three choices on the screen: **Repeat twice** after the teacher (default),
  **Repeat once**, **Recite along**. Remembered on the device.
- **Checked lines play; unchecked lines do not.** A lesson opens with every
  line checked. Each box stands alone, and nothing is checked or cleared
  except by the learner.
- **Tap any line** to check it and play from it, on to the later checked lines.
- **Box above line 1**: "Select all", or "Clear all" when all are checked. With
  nothing checked Play is disabled until a line is tapped or checked.
- **The playing line** is larger and stays in the middle of the list, and the
  others fade back.
- **Pause**, at the bottom or on the playing line, keeps the exact spot, and
  **Resume** carries on from it, in the same turn. Tapping a line's words starts
  that line again. After playing to the end, or reopening the lesson, Play
  starts from the first checked line.
- **The long line** on the waveform drags to any spot in the line; a tap on
  the waveform plays from there. The handles at its ends cut the line
  short.
- Checking never interrupts sound; clearing the last checked line stops it.
- **Version numbers:** people see v1.0, then v1.1, v1.2 and so on, set in
  `config.js`, one number for the student app and the teacher page. Every deploy gets
  the next one, notes in `docs/releases.md`. The build number (91 for v1.0) is internal: it goes up with every
  release in `sw.js` and the `?v=` links, so phones fetch the new files.
- **New releases** load by themselves: Meerly checks when it opens, comes back
  into view or returns to home, and reloads only on a quiet home page.
- **About Meerly** ends Settings with the version and class, and points
  questions to the class WhatsApp group. No contact details are published.
- The class name shows under Meerly on home and in Settings. Private link
  codes are never shown.
- **My Classes** opens from the class name on home or from Settings. It lists
  every class joined on the device, and a box to join another. The class used
  last opens next time. A class that has been switched off leaves the list.
  Audio is kept for one class at a time.
- **Current Lessons** on home lists the practice cards; the whole row opens
  one with only its set lines. **All Lessons** below opens every line.
- More than three current lessons show as the first three and **Show more**.
- **Long slokas in sections:** when `assignment.txt` lists the same lesson
  several times in a row with different ranges, home shows one row
  ("10 parts"). Each range is its own page, with "1.2 of 1.10" under the
  name: page 2 of 10 of the first lesson in the list.
- **Home icon** returns to the home page. **Arrows either side of the name**
  open the previous and next sloka in the list it was opened from (Current
  lessons or All Lessons), going round at the ends.
- **Loop icon** beside Play: off when a lesson is opened, and only the learner
  changes it. On, the checked lines repeat. Off, they play once; in Play all
  the next lesson then follows. In All Lessons it stops after the last one;
  Current Lessons start again at the first, also when there is only one.
- **A lesson can start later than line 1** (`from line 11` in `lines.txt`): earlier
  lines are not shown, in practice ranges either, and the others keep their numbers.
- **A lesson that is not split yet** (`not split yet` in `lines.txt`, sound in
  `000 - full.m4a`, mp3 or wav) shows its name, a slider, Loop, speed and Play. There
  are no lines and no learner's turn. Play all includes it.
- **At most 12 lines on a card.** A longer lesson, or a longer assigned
  range, becomes parts. A part ends where a sloka ends (its caption finishes
  with `॥` or `||`), or else parts are of even size. In All Lessons,
  the arrow at the end of a long lesson's row lists its parts. A part tapped
  there plays alone.
- **Opening starts the sound:** a lesson tapped on home plays straight away,
  all its parts in order, and stops after the last. The arrows either side of
  the name also start the lesson they open. A video waits for a tap.
- **Loading:** three clips at a time, starting with the line that was tapped,
  which plays by itself once it is ready.
- **Play all** beside Current Lessons and All Lessons on home starts at the
  first lesson. Videos are passed over, since they
  cannot start by themselves. For iOS, the tap prepares players for every
  lesson, and the quiet voice for the learner's turns.
- **Short waveform** under the active line (playing or last tapped, the
  first line on opening) and under any line cut short: drag either end to practise part of
  that line. Every turn uses the same part, also when changed while
  playing. The ends snap back to the whole line. Parts reset when the
  lesson is reopened.
- **Clear portions** appears beside the box above line 1 while any line is
  cut short, and returns every line to full length. Checks stay as they are.
- PCM16 WAV clips show their real waveform. YouTube, compressed audio and
  segments of a full recording show a plain bar with the same handles.
- The line being played is shown in larger text. There is no practice
  settings page: speed is beside Play and **अ | En** beside the title.
- **Without internet**, the class page, cards and any lesson opened before
  still open, with the audio that finished downloading. Home says "No
  internet" with **Retry**, and reloads itself when the connection returns.
  Lists and captions are always read fresh when online.
- **The speaker icon** beside "Your turn" opens "Play the teacher
  voice in background?": Off, Soft (default), Medium or Loud. One choice serves every lesson
  and is saved on the device. It is hidden in Recite along, which has no turns,
  and for YouTube on iPhone, where these turns are always silent.
- Code: `practice-lines.js`, `views.js`, `downloads.js`, `lessons.js`, `start.js`.
