---
name: component-habit
description: 'Keeping up: how to work a habit component, a repeating action whose state is a streak.'
---

# Keeping up: the habit

A habit is a repeating action whose state is a streak, not an ending: stretch every morning, practise guitar four times a week, water the plants on Sundays.

**Kept as:** `upsert_component` with `kind` "habit", often under a routine. It never finishes by itself. `repeats` says how often ("Daily"). The days it was done are in `marks`, which the owner adds to by ticking it on the page; `pausedUntil` puts it on hold.

## Use it when

The owner wants to do something again and again and know whether they are keeping it up. A chore that only has to happen on a schedule, with no interest in the streak, is a repeating task, not a habit.

## How it moves

- Add it as **committed** (going). The title is the action; the first line of `body` is how often: "Every day", "Mon, Wed, Fri".
- Each time the owner says they did it, add a dated line to `body`, newest first, and keep the count on the second line: "Streak: 6 days".
- **Missed**: say so plainly on the count line, "Missed yesterday · streak was 6", and carry on. Do not nag and do not ask why.
- **Paused**: say "Paused until …" on the first line. A paused habit is not missed.
- **done**: only when the owner says the habit has served its purpose. **dropped** when they give it up.

## Rules

Record only what the owner tells you. Never mark a day done because it probably was.
