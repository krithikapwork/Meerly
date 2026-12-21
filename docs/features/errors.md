# Errors

**Status: Implemented.** Every error is plain words, no codes, no
dead ends: each screen offers a way back or a retry.

## Purpose

A student or teacher who hits a problem should understand it in one
glance and know the one thing to tap next.

## Error screens and messages (exact words)

| Situation | What shows | Way out |
| --- | --- | --- |
| Offline (student) | Banner "You're offline." over Lessons; built-in lesson still there | Reconnect; entry to student home refetches latest |
| Folder link can't open | "Can't open this folder" | **Retry**, **Change folder**, home icon |
| Drive not configured yet | "Drive isn't connected yet" (student) / "Drive isn't connected yet" status (teacher) | Connect keys; teacher can **Continue** phone-only until then |
| Empty folder | "No lessons yet" with Mirabai | Gear → change folder; home icon |
| A line can't load | Line shows "This line couldn't load (reason)" | **Retry** on the line; rest of the lesson still plays |
| Playback fails/stalls | "Couldn't play Line N — tap Play to try again. (reason)"; Play resets, place kept | Tap **Play** to retry that line |
| YouTube video blocks embedding | "This video can't play here. Try another video." | Play disabled; teacher picks another video |
| YouTube load failure | "This video couldn't load. Try again." | Retry / another link |
| Bad YouTube link | "That doesn't look like a YouTube link." | Fix the link; **Load** stays disabled until it parses |
| Mark end before start | "Mark end after the start." | Mark end later |
| Mic not allowed | "Microphone not allowed." | Allow mic, tap record again |
| Save failure (record) | "Couldn't save. Try again." | Take is kept; Save again |
| Push to Drive failure | "Couldn't push to Drive. Try again." | Phone copy safe and still orange; retry Push |
| Phone storage failure | "Couldn't save on this phone. Keep this page open." + red not-saved icons | Keep page open; free space |
| Storage 80% / full | "Storage almost full" / "Storage full — recording paused" | Delete lessons; YouTube still allowed |
| Full-song split mismatch | "Found 18 lines, 20 captions. Split or merge lines to fix." | Split/merge/delete lines, or fix the pasted captions and split again |
| Captions count mismatch | "12 captions, 10 lines" (Captions page) | Extra captions are kept; add lines or trim captions |
| Google sign-in problems | "Couldn't reach Google. Try again." / "Sign-in didn't finish. Try again." / "Couldn't open your Drive. Try again." | Try again; phone lessons unaffected |
| Push to Drive signed out | "Sign in to push to Drive." | Sign in; local changes are kept |

## Rules

- Errors never strand the user: back/home/retry/change is always
  present, and error screens in the teacher link still offer
  "Switch to teacher view" where the design puts it.
- A failure never loses work silently: phone copies are kept,
  unsaved state is shown with the red icon, and messages say what
  was and wasn't saved.
- Buttons that can't act are disabled, not error-producing
  (Connect with empty field, Create with no name, Load with an
  unparseable link, Play with nothing selected, Mark end with no
  start, Save lesson with no lines, back while recording).
- No technical detail (status codes, stack traces, file ids) is
  ever shown.

## Acceptance checks

- Each message above reachable and worded exactly; retry/change
  paths work; no error screen is a dead end.

## Drive errors show Google's code (v50, Dec 21, 2026)

Krithika asked to see the actual error when Google throttles, so
Drive failures are the one exception to "no codes": the message
names the cause in plain words with Google's status + reason,
on lesson-open failure and home connect failure alike, always
with Retry:

- Throttling/quota: "Google is throttling Drive requests (403
  rateLimitExceeded). Wait a minute, then Retry." (429 likewise.)
- Permission: "Google refused Drive access (403 forbidden).
  Check the folder is shared 'Anyone with the link', then Retry."
- Timeout: "Drive didn't answer in time (timeout). Wait a
  moment, then Retry."
- Network/other HTTP: "Couldn't reach Drive (network)…" /
  "Drive error (500)…".

Lesson opening has a hard 20s deadline: "Loading <name>…" always
ends in the lesson or the error above + Retry, never forever.
