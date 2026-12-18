---
name: component-follow-up
description: 'Chasing: how to work a follow-up component, something waiting on someone else with a day to check back.'
---

# Chasing: the follow-up

A follow-up is something waiting on someone else, with a date to check back: a quote the plumber promised, a refund, an answer from a landlord.

**Kept as:** `upsert_component` with `kind` "follow_up". The title says who and what: "Plumber's quote". `startAt` is the day to check back. `who` is the person waited on. The owner can press Nudge on the page when the day comes, which notes it and moves the day on. What was heard goes in `reply`.

## Use it when

The next move belongs to someone who is not the owner and not you, and it would be forgotten if nobody watched it. If a message of the owner's is what you are waiting on, keep it on that message; a follow-up is for when there is no message, or the waiting outlives it.

## How it moves

- **committed** (waiting): add it in this state. `body` says who owes what, how they were asked and when. `startAt` is the day to check back: pick one from what they promised, or a few days on.
- **proposed** (check-back due): the day has come and nothing has arrived. Put an `ask` on it: "Heard from the plumber?" with choices such as "Yes", "No, nudge them", "Give it a week".
- **Nudged**: the owner chased. Say so in `note`, move `startAt` on, and set it back to committed.
- **done** (heard back): put what came back in `body`, and move on whatever was waiting for it.

## Never

You do not chase anyone yourself. If a nudge needs writing, add a message for the owner to send.
