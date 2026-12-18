---
name: component-purchase
description: 'Shopping: how to work a purchase component, something to buy, from the ask to bought.'
---

# Shopping: the purchase

A purchase is something to buy: a part, a gift, tickets, a service. It ends bought.

**Kept as:** `upsert_component` with `kind` "purchase". The full method is the **shopping** skill; follow it. This page says only how the component moves. Give every candidate its `image`: the address of the product's main photo, taken from the product page while you have it open. The page shows it beside the name.

## Use it when

The owner wants to own or pay for one thing and someone has to pick which. Not for a payment with a due date and nothing to choose (a bill), and not for many items bought for one build (a parts list holding purchases).

## How it moves

1. **request**: the owner's words in `request`. Nothing else.
2. **exploring**: each option you would stand behind goes on with `upsert_candidate` as you find it: name and model as the title, the total `price`, the `url` of the exact product page, the `image` of the product, and in `details` who sells it, when it arrives and the one thing that sets it apart.
3. **proposed**: two to four candidates are there. Say in `body` which you would pick and why, and the day you read the prices.
4. **committed** (to buy): the owner chose, or you set `chosen` because they told you which. The price now counts in the budget. If it must be ordered by a day, leave a task for that.
5. **done** (bought): the owner says they bought it. Set `spent` to what it cost.

## What goes on it

`planned` only when you know roughly what it will cost before there are candidates. `startAt` only when delivery day matters to the Thread.

## Ask the owner

Only what changes which options you would show: a size, a ceiling, new or used. One question, with choices when the answers are few.

## Never

Never buy, order, reserve or pay. The owner does the buying.
