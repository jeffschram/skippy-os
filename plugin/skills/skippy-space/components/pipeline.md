---
name: component-pipeline
description: 'Moving along: how to work a pipeline component, parts of one kind moving through named stages.'
---

# Moving along: the pipeline

A pipeline is parts of one kind moving through stages the owner names: songs through demo, recorded, mixed; rooms through cleared, painted, furnished; applications through sent, interview, offer.

**Kept as:** `upsert_component` with `kind` "pipeline". `stages` names the stages in order; each thing moving through is a line in `items` with the `stage` it is in. The page draws the stages as columns, and the owner moves a line on by pressing it.

## Use it when

There are several of the same thing, each going through the same steps, and the owner wants to see where each one is. Different things in an order are a plan.

## How it moves

- **request** (empty): the stages are named and nothing is in them. Use the owner's names for the stages; ask for them if they did not say.
- **committed** (moving): parts are in stages. When the owner says one moved, move its line to the next heading and say so in `note`.
- **done** (all through): every part is in the last stage.

## Rules

- A part is one line: its name, and a few words if something is holding it up.
- Never move a part on because time has passed.
- Keep empty stages in the body so the path stays visible.
