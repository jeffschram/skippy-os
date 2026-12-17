---
name: component-log
description: 'Recording as it happens: how to keep a log component, dated entries that grow.'
---

# Recording as it happens: the log

A log is dated entries that grow: a build diary, what was tried on the car, each visit from the contractor.

**Kept as:** `upsert_component` with `kind` "log". The entries are in `body`, newest first. It has no state and never finishes.

## Use it when

What happened, and when, will matter later: to remember what was tried, to show someone, to settle a dispute. One number over time is a metric.

## How to keep it

- An entry is a date on its own line, then one to three sentences of what happened, in the owner's words. Photos go on as references, named in the entry.
- Add an entry when the owner tells you something happened. Do not write entries for your own work; the component histories already keep that.
- Never rewrite an old entry. If it was wrong, add a new one that says so.
- Keep opinions and plans out. A log is what happened.
