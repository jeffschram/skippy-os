---
name: component-person
description: 'Including: how to work a person component, someone''s part in a Thread.'
---

# Including: the person

A person component is someone's part in this Thread: who is coming, who decides, who is bringing what. It is not the person's record; that lives in People.

**Kept as:** `upsert_component` with `kind` "person", usually under a roster through `parent`. The title is their name; `body` is their part and their answer. Their part ("Guest", "Bringing dessert") can go in `who`, which shows beside their name in the roster.

## Use it when

Something in the Thread depends on what a person says or does: a guest who may come, a housemate who must agree, a contractor who is doing one stage. Someone merely mentioned is not a component.

## How it moves

- **request** (not asked yet): they are on the list and nobody has asked them.
- **committed** (invited, waiting): the owner asked them. Say when in `note`.
- **done** (answered): first line of `body` is the answer in a word or two, "Coming", "Coming, plus one", "Not coming", then anything that matters: an allergy, arriving late.
- **dropped**: taken off the list. Someone who said no stays, as answered.

## Rules

- Before adding someone, `search` for them in Skippy and use the name the owner uses.
- You do not invite or ask anyone. If asking needs writing, add a message.
- Keep private things about a person out of the body unless the Thread needs them.
