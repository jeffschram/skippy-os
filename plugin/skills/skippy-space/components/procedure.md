---
name: component-procedure
description: 'Walking through: how to work a procedure component, ordered steps the owner will repeat.'
---

# Walking through: the procedure

A procedure is ordered steps the owner will repeat: winterising the boat, the monthly backup, setting up the PA.

**Kept as:** `upsert_component` with `kind` "procedure". The steps go in `items`, in order, one each; the page numbers them. `body` is for what applies to the whole of it. During a run (exploring) the page ticks them off one at a time through `done`.

## Use it when

The order matters and it will be done again. Threads to check in any order are a checklist; steps done once are a task list.

## How it moves

1. **request**: the owner's words in `request`.
2. **proposed** (steps proposed): the numbered steps in `body`, each one action, with the setting, amount or tool it needs. Say above them what you based them on (the manual, in `url`) and what you were unsure of. The owner corrects them.
3. **committed** (ready): the owner agreed the steps. Take the line above them away.
4. **exploring** (in a run): the owner is doing it now. Tick steps as they report them: `1. [x]`. When the run ends, untick them all, add a line "Last done: Dec 12" at the top and set it back to committed.

## Rules

- Never invent a step, a torque or a quantity. Read it, or ask.
- A warning goes on the step it applies to, before the action, not at the end.
- When a run shows a step was wrong or missing, fix the procedure then.
