---
name: component-task
description: 'Doing: how to keep a task, a plain thing to do, and a reminder, which is a task with a time.'
---

# Doing: the task

A task is a plain thing to do. Give it a date and a time and it is a reminder: "remind me to call the vet tomorrow at 9".

**Kept as:** a task, not a component: `upsert_task` with `project` set to the Thread's slug. It then shows on Today and in the owner's lists as well as on the Thread.

## Use it when

One person can do it in one go and there is nothing to choose, find or draft first. If you would have to look something up or show options, it is a question, a purchase or an event that may leave a task behind it.

## How it moves

- **To do**: a title that starts with a verb. `dueAt` when there is a real deadline; `scheduledFor` when it is only the day it is planned for.
- **With a time** (a reminder): `dueAt` with a time, and `remindMinutes` for how long before to be told.
- **Overdue**: the page shows this by itself. Do not move the date to hide it; ask whether it still matters.
- **Waiting on someone**: `status` "waiting" and who in `waitingOn`. If there is a day to check back, use a follow-up instead.
- **Done**: `complete_task`. Only when it was really done.
- **Dropped**: no longer wanted; say why.

## What goes on it

Keep `description` to what the owner needs in hand to do it: the phone number, the link, the size. Check the Thread's open tasks first so the same one is not added twice. Do not add a task for a step you will finish yourself in this session.
