---
name: component-routine
description: 'Keeping a rhythm: how to work a routine component, a set of habits on a schedule.'
---

# Keeping a rhythm: the routine

A routine is a set of habits on a schedule: a morning routine, a weekly training plan, the Sunday reset.

**Kept as:** `upsert_component` with `kind` "routine". Each habit is a habit component under it through `parent`. It never finishes by itself. `repeats` says how often; `pausedUntil` puts the whole routine on hold.

## Use it when

Two or more habits are done together or on one schedule. A single habit stands alone.

## How it moves

- Add it as **committed** (going). First line of `body`: when it happens: "Weekdays, 6:30 am". Second line: today's standing, "2 of 4 done today".
- When the owner tells you what they did, record it on each habit (see the habit skill), then update the second line.
- **Paused**: "Paused until …" on the first line; its habits are paused with it.
- **done** or **dropped** only when the owner says the routine is over.

## Rules

- Keep it small. A routine of more than five habits is not kept; say so once if asked to build one.
- Change it when the owner's days change, not when they miss it.
- No encouragement and no scolding. Say where it stands.
