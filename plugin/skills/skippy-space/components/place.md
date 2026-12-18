---
name: component-place
description: 'Locating: how to work a place component, an address with hours and travel time that events use.'
---

# Locating: the place

A place is an address with its hours and how long it takes to get there, kept once so the events that happen there can use it: the hotel, the venue, the trailhead, the storage unit.

**Kept as:** `upsert_component` with `kind` "place". `location` is the full address. `image` is a picture of it, when the page it comes from has one.

## Use it when

More than one component needs the same address, or where it is has to be chosen before anything can be booked. An event at a one-off address just carries its own `location`.

## How it moves

1. **request**: what the owner asked for: "somewhere to stay near the lake".
2. **exploring**: each real candidate with `upsert_candidate`: the name, the `url`, and in `details` the address, travel time from where they will be, and hours.
3. **proposed**: two to four, your pick and why in `body`.
4. **done** (set): chosen. `location` is the address; `body` holds the hours, travel time, parking, phone and anything awkward about getting in. Then put the same `location` on every event that happens there.

## Never

Never guess hours or travel times; read them, and say the day you did.
