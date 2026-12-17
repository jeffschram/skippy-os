---
name: component-roster
description: 'Counting heads: how to work a roster component, the people in a Thread and where each stands.'
---

# Counting heads: the roster

A roster is people with where each stands: a guest list, who is coming on the trip, who has paid.

**Kept as:** `upsert_component` with `kind` "roster". Each person is a person component under it through `parent`.

## Use it when

Three or more people each have to answer or do the same thing, and the count matters to something else: a table, a headcount, a number of beds.

## How it moves

- **exploring** (gathering): people are on it and not all have answered. First line of `body` is the count as it stands: "6 coming · 2 waiting · 1 not coming".
- **done** (everyone answered): the final count in `body`. Then carry the number to what depends on it: the booking, the order, the seats.

## Rules

- Add people the owner names. Do not guess who should be invited.
- Update the count line every time a person changes.
- You do not contact anyone. When people need chasing, add one message for the owner to send.
