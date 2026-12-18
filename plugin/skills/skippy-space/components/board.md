---
name: component-board
description: 'Collecting: how to keep a board component, a loose collection of references and ideas.'
---

# Collecting: the board

A board is a loose collection of references and ideas: kitchens the owner likes, restaurants to try some day, names for the band.

**Kept as:** `upsert_component` with `kind` "board". References and ideas sit under it through `parent`. It has no state. A reference with an `image` shows as a picture in the grid; one with only a `url` shows as a link under it.

## Use it when

The owner is gathering before deciding, and order does not matter yet. Once they want to choose between a few, that is a decision; the board stays as where the options came from.

## How to keep it

- Add what the owner sends or points at, each as a reference (a link or photo) or an idea (a thought), with a title that says what it is.
- You may add finds of your own when asked to look. Say they are yours in the item's `body`.
- Do not sort, rank or prune it unless asked. One line in the board's `body` on what it is for is enough.
- When something on it is taken up, say on that item what it became.
