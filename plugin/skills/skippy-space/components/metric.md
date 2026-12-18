---
name: component-metric
description: 'Tracking: how to work a metric component, one number followed over time.'
---

# Tracking: the metric

A metric is one number tracked over time: weight, miles run this week, the savings balance, the moisture reading in the crawl space.

**Kept as:** `upsert_component` with `kind` "metric". The title is what is measured. It never finishes by itself. `value` is the unit ("lb"). Each reading is a line in `items` with its number in `value`, and `at` when it is not from today; the page shows the latest, a line of the trend, and a box for the owner to log the next.

## Use it when

The owner wants to see a number move. A value that is set once is a spec. Entries with words and photos are a log.

## How it moves

- Add it as **committed** (tracking). First line of `body`: the latest value with its unit and the day. Second line: the target, when there is one. Then the entries, newest first, one per line: "Dec 12 · 182.4 lb".
- **proposed** (entry due): the owner asked to be prompted and it is time. Put an `ask` on it: "This week's weight?" with no choices.
- When they give a number, add the line, update the first line and set it back to committed.
- **done**: the target was reached or the tracking is over. **dropped** when they stop caring.

## Rules

Record the number the owner gives, with its unit, and never round or correct it. Say a trend only in plain terms the entries support: "down 3 lb in four weeks".
