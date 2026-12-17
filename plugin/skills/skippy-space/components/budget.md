---
name: component-budget
description: 'Costing: how the budget, what a Thread costs against what the owner set, gets filled and kept right.'
---

# Costing: the budget

The budget is what the Thread is expected to cost, against the amount the owner set.

**Kept as:** nothing of its own. The page adds up every component with a cost. The owner's total is the Thread's `budget`, set with `upsert_project`.

## Use it when

Money matters to the Thread: the owner named an amount, or there are three or more costs.

## How it fills

- **No budget set**: costs add up with nothing to compare against. If a ceiling would change what you look for, ask for it once, first, as a question: "Roughly how much?"
- **Under** and **over**: the page shows which. When a choice would take the Thread over, say so on that component before the owner chooses, with what would bring it back.
- **Settled**: everything is paid. `spent` is on each component.

## What makes it right

- `planned` is what you expect it to cost, not the most the owner would pay. Leave it empty while you are still looking; a chosen candidate's `price` counts by itself.
- `spent` is what was really paid, set when the owner says so.
- Count the whole party and the whole stay: two tickets, two nights, with taxes and fees.
- Include what is easy to forget: fuel, parking, tips, delivery. Put each on the component it belongs to, or on a bill.
- A cost that is not yet paid stays planned. Never show something as spent because it was booked.
