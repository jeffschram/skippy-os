---
name: component-decision
description: 'Deciding: how to work a decision component, options that end in a choice.'
---

# Deciding: the decision

A decision is a question to settle between a few options: drive or take the train, tile or wood, which weekend. It ends decided, and is then saved to Memory by itself.

**Kept as:** `upsert_component` with `kind` "decision". The question is the title; the options are its candidates.

## Use it when

Other parts of the Thread cannot go on until one of a few options is picked, and the pick is the owner's. If one option is something to buy or book, the decision comes first and the purchase or event follows from it.

## How it moves

1. **request**: the owner's words in `request`, and what matters in choosing in `body` if they said.
2. **exploring**: each option with `upsert_candidate`: a short title, the `price` when it has one, and in `details` what it means for the rest of the Thread: time, cost, effort, risk.
3. **proposed**: two to four options that are really different. In `body`: which you would pick and why, in a short paragraph. Put what sets each apart in that option's `details`, not in the body.
4. **done** (decided): the owner chose; set `chosen`, and their reason in `why` if they gave one. Then carry it through at once: add or move the components that follow from it, and drop the ones it rules out.

## Rules

- Never choose for the owner unless they told you to, or told you which.
- An option must carry everything needed to act on it, because when the owner chooses on the page no message reaches you.
- Do not offer an option you would not stand behind just to make up the number.
