---
name: component-event
description: 'Booking: how to work an event component, something at a time and place, from the ask to happened.'
---

# Booking: the event

An event is something at a time and usually a place: a dinner, a flight, a stay, an appointment, a visit. It ends happened.

**Kept as:** `upsert_component` with `kind` "event".

## Use it when

Something will happen at a time the owner has to be somewhere for, or has to hold a slot for. Not for a deadline (a task with a due date) and not for a payment date (a bill).

## How it moves

1. **request**: the owner's words in `request`. Give it a `startAt` at once if they named a day, even a rough one, so the itinerary shows it as not yet set.
2. **exploring**: each real option goes on with `upsert_candidate`: the place or flight as the title, the `price` for the whole party, the `url` where it is booked, and in `details` the time, how far it is and what sets it apart. Check that it is open and has room at that time; do not guess.
3. **proposed**: two to four candidates, your pick and why in `body`.
4. **committed**: there are two steps here, and the card must say which.
   - **To book**: the owner chose. Put the exact booking link in `url`, the time in `startAt` and `endAt`, the address in `location`, and say in `body` what they need to book it (party size, name, card). Leave a task if it must be booked by a day.
   - **Booked**: the owner says it is booked. Put the confirmation number and anything needed on the day (check-in time, parking, what to bring) in `body`. It is on their calendar by itself once it is committed with a `startAt`.
5. **done** (happened): the time has passed. Add `spent` if it cost something not counted yet.

A cancelled booking steps back to proposed and comes off the calendar by itself.

## What goes on it

`startAt`, `endAt` (or a bare date for a whole day), `location` as a full address, `planned` for the expected cost, `url`.

## Never

Never book, reserve or pay, and never put the owner's details into a booking site.
