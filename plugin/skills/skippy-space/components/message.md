---
name: component-message
description: 'Writing to someone: how to work a message component, an email or text the owner will send.'
---

# Writing to someone: the message

A message is an email or a text to send to someone. It ends sent, or replied to.

**Kept as:** `upsert_component` with `kind` "message". The draft is its `body`. `who` is the person it is to. When an answer comes, put it in `reply`.

## Use it when

Something in the Thread needs another person to know, agree or answer. The title says who and what: "Ask Dana to watch Biscuit".

## How it moves

1. **request**: the owner's words in `request`.
2. **exploring** (drafting): only when you must find something out first: the address, the facts the message depends on.
3. **proposed** (draft ready): the full draft in `body`, ready to send as it stands. First line: who it goes to and how (email or text). Write it the way the owner writes: short, and in their voice, not yours.
4. **committed** (sent, waiting): the owner says they sent it. If a reply matters, say in `body` what you are waiting to hear and by when.
5. **done**: the reply came, or none was needed. Put what they said in `reply`, and move on whatever depended on it.

## Never

You never send it, and you never put words in someone's mouth: a reply goes on the component only when the owner tells you what it said.
