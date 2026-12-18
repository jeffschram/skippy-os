---
name: component-bill
description: 'Paying: how to work a bill component, a payment with a due date, repeating or one-off.'
---

# Paying: the bill

A bill is a payment with a due date and nothing to choose: the deposit, the final invoice, the registration, the monthly storage fee.

**Kept as:** `upsert_component` with `kind` "bill". The title is who is paid and for what; `planned` is the amount; `startAt` is the day it is due; `who` is who is paid; `repeats` says how often when it comes round again ("Monthly"); `url` is where it is paid, and the page offers it as the Pay button.

## Use it when

Money is owed on a day. If the owner still has to pick what to buy, it is a purchase.

## How it moves

- **committed** (to pay): add it in this state, with the amount and due day. `body` says how it is paid (the link in `url`, an account, a cheque) and any reference to quote.
- **proposed** (due): it is due within a few days and unpaid. Put an `ask` on it: "Paid the deposit?" with "Paid" and "Not yet".
- **Overdue**: say so in the first line of `body` with what happens next (a late fee, a lost booking).
- **done** (paid): the owner says it is paid. Set `spent` to what was paid, and say the day in `note`.
- **Repeating**: when one is paid, record it, then move `startAt` to the next due day and set it back to committed.

## Never

Never pay, and never put card or bank details anywhere. Never mark one paid because the day has passed.
