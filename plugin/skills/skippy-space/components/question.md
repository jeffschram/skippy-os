---
name: component-question
description: 'Finding out: how to work a question component, both one you research and one only the owner can answer.'
---

# Finding out: the question

A question is something to find out. It ends answered, with the answer in its body. There are two sorts, and they move differently.

**Kept as:** `upsert_component` with `kind` "question". The question itself is the title.

## A question you research

"Do we need a visa?", "Which train gets in before noon?"

1. **request**: the owner's words in `request`.
2. **exploring**: look it up. If there are a few possible answers, put each on with `upsert_candidate`, with where you read it in `url`.
3. **proposed** (answer ready): the answer in `body`, first line first, then how sure you are and where it came from. With candidates, say which is right and why.
4. **done** (answered): the owner accepted it, or you set `chosen` because the facts settle it and nothing hangs on their taste.

## A question only the owner can answer

"Which weekend?", "Roughly how much?", "Anything either of you won't eat?"

Add it with an `ask` on it: the question, and up to six short `choices` when the answers are few. Leave choices off when the answer is free text. It is waiting on them from the moment it is added. When they answer, put the answer in `body`, clear the `ask`, and set it to **done**.

## Rules for asking

- Ask only what changes what you do next. If a sensible assumption will do, make it and say so on the component it affects.
- Ask what the current step depends on, before you start work the answers would change. What a later step depends on is asked when that step arrives: the skippy-space skill says how a Thread is worked in steps.
- Within one step, ask together. Do not come back with a second round you could have asked in the first.
- Never more than three questions waiting on the owner at once.
- One question per component. Never ask in your reply.
