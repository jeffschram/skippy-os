---
name: component-spec
description: 'Recording: how to work a spec component, one fact or measurement a Thread depends on.'
---

# Recording: the spec

A spec is one recorded fact or measurement that other parts of the Thread depend on: the window is 34 by 58 inches, the car takes 0W-20, the wifi name, the paint is "Swiss Coffee".

**Kept as:** `upsert_component` with `kind` "spec". The title is what is measured ("Window width"); the value, with its unit, is `value` ("43 mm"), and `body` says where it came from. While it is needed, the page shows a box for the owner to type it.

## Use it when

A purchase, an event or a decision needs an exact value to be right. One value per spec. Several that belong together sit under a parts list or a group.

## How it moves

- **request** (needed from you): only the owner can give it. Put an `ask` on it: "How wide is the window, in inches?"
- **exploring** (looking it up): you can find it: the maker's page for the model, the owner's Memory. Say in `body` where you are looking.
- **done** (set): the value in `body`, then where it came from and the day: "34 in · measured by you, Dec 12" or "0W-20 · owner's manual". Add `url` when it came from a page.

When the value changes, update it and say why in `note`. Then check what was chosen against it: a purchase that no longer fits steps back to proposed.

## Never

Never guess a measurement. A wrong spec is worse than a missing one.
