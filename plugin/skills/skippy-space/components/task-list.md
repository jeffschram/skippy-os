---
name: component-task-list
description: 'Listing: how to keep a task list, a Thread''s tasks kept together.'
---

# Listing: the task list

A task list is tasks kept together under one name: "Before we leave", "Demolition", "Threads to return".

**Kept as:** tasks with `upsert_task`, each with `project` set to the Thread's slug. A list with a name of its own is a phase: `create_phase` with the list's name, then each task's `phaseId`.

## Use it when

There are three or more plain things to do that belong together. One or two are just tasks.

## How it moves

- **request**: the owner asked for a list: "what do we need to do before we go?"
- **To do**: write the tasks, each starting with a verb, in the order they should be done. Dates only where there is a real deadline.
- **Partly done** and **all done**: the page shows this from the tasks. Finish one with `complete_task` only when it was done.

## What makes it good

- Every task is something one person can do in one go. "Sort out the car" is not; "Check tyre pressure" is.
- Leave out what you will do yourself and what is already on another component.
- Say who, when it is not the owner: put them in `waitingOn`.
- Do not write tasks to look thorough. A short list that is all true beats a long one.
- A list the owner will use again (packing, closing up the cabin) is a checklist, not a task list.
