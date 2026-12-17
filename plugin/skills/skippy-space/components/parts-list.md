---
name: component-parts-list
description: 'Sourcing: how to work a parts list component, the purchases and specs for one build.'
---

# Sourcing: the parts list

A parts list is everything to buy for one build, with the measurements it depends on: the materials for a deck, the components of a PC, the supplies for a party.

**Kept as:** `upsert_component` with `kind` "parts_list". Each part is a purchase, and each measurement a spec, under it through `parent`.

## Use it when

Several things must be bought, and they have to fit each other or one set of measurements. Unrelated things to buy are separate purchases.

## How it moves

1. **request**: what is being built, in the owner's words.
2. **exploring** (gathering): add the specs first, and get the ones only the owner can give. Then add a purchase for each part and work each with the shopping skill.
3. **proposed** (needs a choice): one or more parts wait on the owner. Say in `body` which, and the total as it stands.
4. **done** (complete): every part is bought.

## What makes it right

- Quantities in each part's title: "Deck screws, 3 in · 2 boxes".
- Check every part against the specs and against the other parts before proposing it. Say what you could not confirm fits.
- One shop for as much as is sensible, and say what delivery adds.
- When a spec changes, go back through the parts it touches.
