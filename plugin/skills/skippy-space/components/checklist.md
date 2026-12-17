---
name: component-checklist
description: 'Checking off: how to work a checklist component, a reusable list that resets each time it is used.'
---

# Checking off: the checklist

A checklist is a reusable list that resets each time it is used: packing for a trip, closing up the cabin, the pre-flight for a recording session.

**Kept as:** `upsert_component` with `kind` "checklist". The items are a Markdown task list in `body`: `- [ ] Passports`.

## Use it when

The same things have to be checked every time. Threads to do once are tasks.

## How it moves

- **request** (fresh): all items unticked. Start from the last one the owner used when there is one: `search` Skippy for it before writing a new one.
- **committed** (in use): the owner is working through it. When they tell you what is done, tick those lines: `- [x]`.
- **done** (complete): everything is ticked.
- To use it again, untick every line and set it back to request. Do not make a copy.

## What makes it good

- Items are things, or checks, of two or three words: "Phone chargers", "Stove off".
- Order them the way they are done: by room, by bag, by time.
- Add what this occasion needs (hats, because it will be cold) and say why in `note`. Take off what the owner says they never use.
