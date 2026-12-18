---
name: component-reference
description: 'Filing: how to use a reference component, a link, file, photo or receipt kept with a Thread.'
---

# Filing: the reference

A reference is a link, a file, a photo or a receipt kept with the Thread so it can be found again: the booking confirmation, the manual, the inspiration photo, the receipt for a return.

**Kept as:** `upsert_component` with `kind` "reference". It has no state. `url` is where it is; the title is what it is, in plain words, not the page's own title. `image` is a picture of it when it is one to look at; `who` is where it came from; `spent` is the amount when it is a receipt.

## Use it when

The thing itself lives somewhere else and the Thread only needs to point at it. If the owner needs the words and not the page, it is a note; if they need one value from it, it is a spec.

## How to keep it

- One per link or file. `body` is one line on why it is here: "Return by Jan 15 · order 88213".
- A receipt carries the amount on the component that was bought (`spent` there), not on the reference.
- Put it under the component it belongs to when there is a board or a group for it; otherwise leave it loose.
- Do not file every page you read while researching. File what the owner will open again.
