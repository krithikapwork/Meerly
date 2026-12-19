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
| A line can't load | Line shows "This line couldn't load" | **Retry** on the line; rest of the lesson still plays |
| YouTube video blocks embedding | "This video can't play here. Try another video." | Play disabled; teacher picks another video |
| YouTube load failure | "This video couldn't load. Try again." | Retry / another link |
| Bad YouTube link | "That doesn't look like a YouTube link." | Fix the link; **Load** stays disabled until it parses |
| Mark end before start | "Mark end after the start." | Mark end later |
| Mic not allowed | "Microphone not allowed." | Allow mic, tap record again |
| Save failure (record) | "Couldn't save. Try again." | Take is kept; Save again |
| YouTube Drive save failure | "Saved on this phone. Drive didn't save — tap Save lesson again." | Phone copy safe; retry Save lesson |
| Phone storage failure | "Couldn't save on this phone. Keep this page open." + red not-saved icons | Keep page open; free space |
| Storage 80% / full | "Storage almost full" / "Storage full — recording paused" | Delete lessons; YouTube still allowed |
| Google sign-in problems | "Couldn't reach Google. Try again." / "Sign-in didn't finish. Try again." / "Couldn't open your Drive. Try again." | Try again; phone lessons unaffected |
| Save to Drive signed out | "Sign in to save to Drive." | Sign in; order change is kept |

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
