---
name: component-itinerary
description: 'Scheduling: how the itinerary, a Thread''s events laid out by day, gets filled and kept right.'
---

# Scheduling: the itinerary

The itinerary is the Thread's events laid out by day. On the day it is what the owner reads instead of the rest of the page.

**Kept as:** nothing of its own. The page works it out from every component that has a time. You shape it by what you put on those components.

## Use it when

The Thread is built around days: a trip, a party, a move. Set the Thread's `finish` to "date" and its `targetDate` with `upsert_project`, and it shows from the first dated component.

## How it fills

- **Taking shape**: give a component its `startAt` as soon as a time is known or even likely, while it is still proposed. It shows as not yet set.
- **All set**: every dated component is committed. Then read it through as the owner will on the day and fix what does not work: two things at once, no time to get from one to the next, a place that is shut, nowhere to eat.
- **Past**: it stays as the record.

## What makes it useful

- Every event has a real start, an end when it matters, and a full address in `location`.
- Travel is an event too: the drive up, the flight, the transfer. Check-in and check-out are events.
- What is needed on the day sits on the event it belongs to: the confirmation number, parking, what to bring, the weather when it changes what to wear.
- Order by time. Never add an entry to pad a day.
