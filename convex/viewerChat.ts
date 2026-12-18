import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { findEntity, mention, type Ref } from "./lib/entities";
import { BRIEF_REQUEST, chatOfRecord, DELEGATE_REQUEST, DELEGATE_SHOWN, describeScope, failTurn, inFlight, queueTurn, startChat, surfaceRequest } from "./chats";
import { filesOnMessage, presentFile } from "./files";
import { componentById } from "./components";
import { refuse, requireText } from "./lib/common";
import { slugify } from "./threads";
import { cardDraft, entityType } from "./schema";
import { OWNER, requireOwner } from "./viewer";

/**
 * Chats, as the owner's dashboard reads and writes them. Public, owner-only,
 * like the functions in `viewer.ts`.
 */

/** An image or PDF the browser has already sent to storage, to go with a message. */
const upload = v.object({ storageId: v.id("_storage"), fileName: v.string() });

/**
 * Starts a chat with its first message. `about` makes it a chat about one
 * record; without it, an idea chat. A record, Threads included, has one chat,
 * so a message about it goes on the end of that chat when there is one.
 */
export const start = mutation({
  args: {
    text: v.string(),
    about: v.optional(v.object({ type: entityType, id: v.string() })),
    files: v.optional(v.array(upload)),
    /** A component of the Thread the message is about, when the owner pointed at one. */
    component: v.optional(v.string()),
  },
  handler: async (ctx, { component, ...args }): Promise<{ chatId: string }> => {
    await requireOwner(ctx);
    if (!component) return { chatId: await startChat(ctx, args) };
    const pointed = await componentById(ctx, component);
    return { chatId: await startChat(ctx, { ...args, prompt: `[About the ${pointed.kind} component "${pointed.title}" (id ${pointed._id}).]\n\n${args.text}` }) };
  },
});

/** What a new Thread's session is asked, on top of the owner's request. */
const THREAD_REQUEST = (text: string) =>
  [
    "[The owner has just started this Thread from Home with the request below. Nothing has been made for it yet.",
    "Give it a short, plain title with upsert_thread, keeping its slug. Then add the components it needs, as the space rules in your instructions say, and start on them.]",
    "",
    text,
  ].join("\n");

/**
 * Starts a Thread from a request typed on Home: a Thread named after the
 * request's first line, holding the request in the owner's words, with the
 * request sent to its chat. The session works out what it is made of.
 */
export const startThread = mutation({
  args: { text: v.string(), files: v.optional(v.array(upload)) },
  handler: async (ctx, args): Promise<{ slug: string }> => {
    await requireOwner(ctx);
    const text = requireText(args.text, "text");
    const firstLine = text.split("\n")[0].trim();
    const title = firstLine.length > 60 ? `${firstLine.slice(0, 59)}…` : firstLine;
    // A short address: the first few words, not the whole sentence.
    const base = slugify(firstLine.split(/\s+/).slice(0, 6).join(" ")).slice(0, 40).replace(/-+$/, "") || "thing";
    const taken = async (slug: string) =>
      (await ctx.db
        .query("threads")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique()) !== null;
    let slug = base;
    for (let n = 2; await taken(slug); n++) slug = `${base}-${n}`;
    await ctx.runMutation(internal.threads.upsert, { actor: OWNER, slug, title, request: text });
    await startChat(ctx, { text, about: { type: "thread", id: slug }, files: args.files, prompt: THREAD_REQUEST(text) });
    return { slug };
  },
});

/**
 * The owner answers the question a component was asking. The answer goes to
 * the Thread's chat as their next message, with the question it answers, and
 * the question comes off the component.
 */
export const answerAsk = mutation({
  args: { id: v.string(), answer: v.string() },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    const component = await componentById(ctx, args.id);
    if (!component.ask) throw refuse("invalid_arguments", "That question has been answered.");
    const answer = requireText(args.answer, "answer");
    const thread = (await ctx.db.get(component.threadId))!;
    // An answer never has to wait for the last one to be dealt with: it joins the queue behind it.
    await startChat(ctx, {
      text: answer,
      behind: true,
      about: { type: "thread", id: thread.slug },
      prompt: `[The owner's answer to the question on the ${component.kind} component "${component.title}" (id ${component._id}): "${component.ask.question}"]\n\n${answer}`,
    });
    await ctx.runMutation(internal.components.upsert, { actor: OWNER, id: component._id, ask: null, note: `Answered: ${answer}`.slice(0, 500) });
    // Shown on the card until Claude gets to it, so the owner can see their answer went in.
    await ctx.db.patch(component._id, { answered: answer.slice(0, 500) });
    return null;
  },
});

/**
 * Hands a task to its chat's session to work on. The chat shows a short line
 * from the owner; the session is asked to do what it can and report as it goes.
 */
export const delegate = mutation({
  args: { taskId: v.string() },
  handler: async (ctx, args): Promise<{ chatId: string }> => {
    await requireOwner(ctx);
    const id = ctx.db.normalizeId("tasks", args.taskId);
    const task = id ? await ctx.db.get(id) : null;
    if (!task) throw refuse("not_found", `There is no task with the id "${args.taskId}".`);
    if (task.status === "done" || task.status === "cancelled") throw refuse("invalid_arguments", "That task is closed. Reopen it first.");
    const chatId = await startChat(ctx, { text: DELEGATE_SHOWN, about: { type: "task", id: args.taskId }, kind: "delegate", prompt: DELEGATE_REQUEST });
    return { chatId };
  },
});

export const send = mutation({
  args: { chatId: v.string(), text: v.string(), files: v.optional(v.array(upload)) },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    const id = ctx.db.normalizeId("chats", args.chatId);
    const chat = id ? await ctx.db.get(id) : null;
    if (!chat) throw refuse("not_found", "That chat is no longer there.");
    if (chat.state === "archived") throw refuse("invalid_arguments", "That chat is archived.");
    await queueTurn(ctx, chat._id, args.text, { files: args.files });
    return null;
  },
});

/**
 * The owner pressed a button on a screen under a reply. Their words go into
 * the chat as their next message, the button's name and data go to the
 * session with them, and the screen is closed.
 */
export const answerSurface = mutation({
  args: { messageId: v.string(), surfaceId: v.string(), name: v.string(), context: v.optional(v.string()), said: v.optional(v.string()) },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    const id = ctx.db.normalizeId("chatMessages", args.messageId);
    const message = id ? await ctx.db.get(id) : null;
    const surface = message?.surfaces?.find((entry) => entry.surfaceId === args.surfaceId);
    if (!message || !surface) throw refuse("not_found", "That screen is no longer there.");
    if (surface.answer) throw refuse("invalid_arguments", "That screen has been answered.");
    const chat = (await ctx.db.get(message.chatId))!;
    if (chat.state === "archived") throw refuse("invalid_arguments", "That chat is archived.");
    let context: unknown;
    try {
      context = args.context ? JSON.parse(args.context) : undefined;
    } catch {
      context = args.context;
    }
    const said = args.said?.trim() || args.name.replaceAll("_", " ");
    await queueTurn(ctx, chat._id, said, { prompt: surfaceRequest(said, args.surfaceId, args.name, context) });
    await ctx.db.patch(message._id, {
      surfaces: message.surfaces!.map((entry) => (entry.surfaceId === args.surfaceId ? { ...entry, answer: { at: Date.now(), said } } : entry)),
    });
    return null;
  },
});

/** Stops waiting for a reply. What the mini had written so far stays. */
export const cancel = mutation({
  args: { chatId: v.string() },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    const id = ctx.db.normalizeId("chats", args.chatId);
    if (!id) return null;
    // Everything waiting in the chat stops, not only the one being worked on.
    const turns = await ctx.db
      .query("chatTurns")
      .withIndex("by_chat", (q) => q.eq("chatId", id))
      .order("desc")
      .take(20);
    for (const turn of turns.filter(inFlight)) {
      await failTurn(ctx, turn, "You stopped this one.");
      await ctx.db.patch(turn._id, { status: "cancelled" });
    }
    return null;
  },
});

/** One chat: its messages, what the mini is doing on the latest one, and when the mini was last heard from. */
export const chat = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const id = ctx.db.normalizeId("chats", args.id);
    const found = id ? await ctx.db.get(id) : null;
    return found ? await presentChat(ctx, found) : null;
  },
});

/**
 * The one chat about a record, in full, or null when nothing has been said
 * about it yet. Chats made before a record had only one are listed under
 * `earlier`, newest first.
 */
export const itemChat = query({
  args: { type: entityType, id: v.string() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const record = await findEntity(ctx, args.type, args.id);
    if (!record) return { chat: null, earlier: [] };
    const found = await chatOfRecord(ctx, { kind: "item", entityRef: record.ref });
    if (!found) return { chat: null, earlier: [] };
    const others = await ctx.db
      .query("chats")
      .withIndex("by_item", (q) => q.eq("scope.entityRef.entityId", record.ref.entityId))
      .order("desc")
      .take(20);
    return {
      chat: await presentChat(ctx, found),
      earlier: others
        .filter((row) => row._id !== found._id)
        .map((row) => ({ id: row._id, title: row.title, updatedAt: new Date(row.updatedAt).toISOString() })),
    };
  },
});

async function presentChat(ctx: QueryCtx, found: Doc<"chats">) {
  const messages = await ctx.db
    .query("chatMessages")
    .withIndex("by_chat", (q) => q.eq("chatId", found._id))
    .take(400);
  // The turn the page speaks of is the one being worked on: the oldest still in flight, or else the newest.
  const recent = await ctx.db
    .query("chatTurns")
    .withIndex("by_chat", (q) => q.eq("chatId", found._id))
    .order("desc")
    .take(20);
  const turn = recent.filter(inFlight).at(-1) ?? recent[0];
  const hosts = await ctx.db.query("agentHosts").collect();
  return {
    id: found._id,
    title: found.title,
    state: found.state,
    continuedAt: found.continuedAt ? new Date(found.continuedAt).toISOString() : undefined,
    scope: await describeScope(ctx, found.scope),
    messages: await Promise.all(
      messages.map(async (message) => ({
        id: message._id,
        role: message.role,
        content: message.content,
        status: message.status,
        at: new Date(message.createdAt).toISOString(),
        files: message.role === "user" ? await Promise.all((await filesOnMessage(ctx, message._id)).map((file) => presentFile(ctx, file))) : [],
        cards: await Promise.all((message.cards ?? []).map((card) => presentCard(ctx, card))),
        surfaces: (message.surfaces ?? []).map((surface) => ({
          surfaceId: surface.surfaceId,
          messages: surface.messages,
          answer: surface.answer ? { at: new Date(surface.answer.at).toISOString(), said: surface.answer.said } : undefined,
        })),
      })),
    ),
    turn: turn ? { status: turn.status, activity: turn.activity, error: turn.error, kind: turn.kind, replyId: turn.assistantMessageId } : null,
    /** When the chat runner last said it was alive. The page works out from this whether the mini is there. */
    miniSeenAt: hosts.length > 0 ? Math.max(...hosts.map((host) => host.lastSeenAt)) : null,
  };
}

type Card = NonNullable<Doc<"chatMessages">["cards"]>[number];

async function presentCard(ctx: QueryCtx, card: Card) {
  const made = card.resultRef ? await findEntity(ctx, card.resultRef.entityType, card.resultRef.entityId) : null;
  return {
    cardId: card.cardId,
    kind: card.kind,
    draft: card.draft,
    state: card.state,
    /** What it created, once accepted. Missing if that record has since been deleted. */
    result: made ? mention(made) : undefined,
  };
}

/**
 * Creates the record a card offers, from the draft as the owner left it. A
 * Thread card also moves the chat to the new Thread: the chat becomes that
 * Thread's, and what the chat's other cards make joins it, whether they are
 * accepted before the Thread card or after.
 */
export const acceptCard = mutation({
  args: { messageId: v.string(), cardId: v.string(), draft: v.optional(cardDraft) },
  handler: async (ctx, args): Promise<{ type: string; id: string }> => {
    await requireOwner(ctx);
    const messageId = ctx.db.normalizeId("chatMessages", args.messageId);
    const message = messageId ? await ctx.db.get(messageId) : null;
    const card = message?.cards?.find((entry) => entry.cardId === args.cardId);
    if (!message || !card) throw refuse("not_found", "That card is no longer there.");
    if (card.state === "accepted") throw refuse("invalid_arguments", "That card has already been used.");
    const chat = (await ctx.db.get(message.chatId))!;
    const draft = args.draft ?? card.draft;
    const promoted = chat.promotedTo?.entityType === "thread" ? await findEntity(ctx, "thread", chat.promotedTo.entityId) : null;

    let ref: Ref;
    switch (card.kind) {
      case "task": {
        const thread = draft.thread ?? promoted?.publicId;
        const result = await ctx.runMutation(internal.tasks.upsert, {
          actor: OWNER,
          title: draft.title ?? "",
          ...(draft.description ? { description: draft.description } : {}),
          ...(draft.dueAt ? { dueAt: draft.dueAt } : {}),
          ...(thread ? { thread } : {}),
        });
        ref = { entityType: "task", entityId: result.task.id };
        break;
      }
      case "event": {
        const result = await ctx.runMutation(internal.agenda.upsertEvent, {
          actor: OWNER,
          title: draft.title ?? "",
          startAt: draft.startAt ?? "",
          ...(draft.endAt ? { endAt: draft.endAt } : {}),
          ...(draft.location ? { location: draft.location } : {}),
          ...(draft.description ? { description: draft.description } : {}),
          ...(promoted ? { thread: promoted.publicId } : {}),
        });
        ref = { entityType: "event", entityId: result.event.id };
        break;
      }
      case "thread": {
        const result = await ctx.runMutation(internal.threads.upsert, {
          actor: OWNER,
          title: draft.title ?? "",
          ...(draft.summary ? { summary: draft.summary } : {}),
          ...(draft.notes ? { notesPad: draft.notes } : {}),
        });
        if (!result.created) throw refuse("thread_exists", "There is already a Thread with that name. Change the title and try again.");
        const thread = (await findEntity(ctx, "thread", result.thread.slug))!;
        ref = thread.ref;
        // The idea chat becomes the new Thread's chat.
        await ctx.db.patch(chat._id, { scope: { kind: "item", entityRef: ref }, state: "promoted", promotedTo: ref, updatedAt: Date.now() });
        await gatherEarlier(ctx, chat._id, result.thread.slug);
        break;
      }
      case "note": {
        const result = await ctx.runMutation(internal.knowledge.upsert, {
          actor: OWNER,
          kind: "note",
          ...(draft.title ? { title: draft.title } : {}),
          ...(draft.body ? { body: draft.body } : {}),
          ...(promoted ? { about: [{ type: "thread" as const, id: promoted.publicId }] } : {}),
        });
        ref = { entityType: "knowledge", entityId: result.knowledge.id };
        break;
      }
      case "person": {
        const result = await ctx.runMutation(internal.people.upsert, {
          actor: OWNER,
          name: draft.name ?? "",
          ...(draft.email ? { emails: [draft.email] } : {}),
          ...(draft.phone ? { phoneNumbers: [draft.phone] } : {}),
          ...(draft.company ? { company: draft.company } : {}),
        });
        ref = { entityType: "person", entityId: result.person.id };
        break;
      }
      case "recurrence": {
        if (!draft.rule) throw refuse("invalid_arguments", "This card has no rule for how it repeats.");
        const result = await ctx.runMutation(internal.agenda.upsertRecurrence, {
          actor: OWNER,
          title: draft.title ?? "",
          rule: draft.rule,
          ...(draft.description ? { description: draft.description } : {}),
          ...(draft.nextDue ? { nextDue: draft.nextDue } : {}),
        });
        ref = { entityType: "recurrence", entityId: result.recurrence.id };
        break;
      }
    }
    await setCard(ctx, message, card.cardId, { draft, state: "accepted", resultRef: ref });
    const made = (await findEntity(ctx, ref.entityType, ref.entityId))!;
    return { type: ref.entityType, id: made.publicId };
  },
});

/** Puts a card aside. Nothing was created, and nothing is left anywhere else. */
export const dismissCard = mutation({
  args: { messageId: v.string(), cardId: v.string() },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    const messageId = ctx.db.normalizeId("chatMessages", args.messageId);
    const message = messageId ? await ctx.db.get(messageId) : null;
    const card = message?.cards?.find((entry) => entry.cardId === args.cardId);
    if (!message || !card) throw refuse("not_found", "That card is no longer there.");
    if (card.state === "offered") await setCard(ctx, message, card.cardId, { state: "dismissed" });
    return null;
  },
});

/**
 * Asks the chat's session for a brief to carry the work on in the Claude app.
 * When it is written it is kept: in the Thread's notes, or as a note.
 */
export const continueInClaude = mutation({
  args: { chatId: v.string() },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    const id = ctx.db.normalizeId("chats", args.chatId);
    const found = id ? await ctx.db.get(id) : null;
    if (!found) throw refuse("not_found", "That chat is no longer there.");
    await queueTurn(ctx, found._id, BRIEF_REQUEST, { kind: "brief" });
    return null;
  },
});

/** Puts a chat away, or brings it back. An archived chat is off the lists and takes no more messages. */
export const archive = mutation({
  args: { chatId: v.string(), restore: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    const id = ctx.db.normalizeId("chats", args.chatId);
    const found = id ? await ctx.db.get(id) : null;
    if (!found) throw refuse("not_found", "That chat is no longer there.");
    await ctx.db.patch(found._id, { state: args.restore ? (found.promotedTo ? "promoted" : "open") : "archived" });
    return null;
  },
});

/**
 * The latest chats started on Home, newest first, for the chat list beside
 * every page. A chat about a record lives on that record's page and is left
 * out, unless it began on Home and became a Thread's chat. Archived ones are
 * left out too. Each comes with a line of its latest words to tell it by.
 */
export const chats = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const limit = Math.min(Math.max(Math.floor(args.limit ?? 8), 1), 50);
    const rows: Doc<"chats">[] = [];
    for await (const row of ctx.db.query("chats").withIndex("by_updated").order("desc")) {
      if (row.state === "archived" || (row.scope.kind !== "home" && !row.promotedTo)) continue;
      rows.push(row);
      if (rows.length === limit) break;
    }
    return {
      chats: await Promise.all(
        rows.map(async (row) => ({
          id: row._id,
          title: row.title,
          state: row.state,
          scope: await describeScope(ctx, row.scope),
          updatedAt: new Date(row.updatedAt).toISOString(),
          preview: await latestWords(ctx, row._id),
        })),
      ),
    };
  },
});

/** How much of a chat's latest message the list shows: about two lines, before the list cuts it to one. */
const PREVIEW_CHARS = 160;

/**
 * The start of a chat's latest message that has words, flattened to one plain
 * line: no Markdown marks, no line breaks. Null when nothing has been said.
 */
async function latestWords(ctx: QueryCtx, chatId: Id<"chats">): Promise<string | null> {
  const recent = await ctx.db
    .query("chatMessages")
    .withIndex("by_chat", (q) => q.eq("chatId", chatId))
    .order("desc")
    .take(4);
  const words = recent.find((message) => message.content.trim() !== "")?.content;
  if (!words) return null;
  const plain = words
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > PREVIEW_CHARS ? `${plain.slice(0, PREVIEW_CHARS).trimEnd()}…` : plain;
}

/**
 * What this chat's cards made before the Thread existed joins the Thread,
 * so the order the cards are accepted in does not matter. A task or event that
 * is already in another Thread stays where it is.
 */
async function gatherEarlier(ctx: MutationCtx, chatId: Id<"chats">, slug: string) {
  const messages = await ctx.db
    .query("chatMessages")
    .withIndex("by_chat", (q) => q.eq("chatId", chatId))
    .collect();
  for (const message of messages) {
    for (const card of message.cards ?? []) {
      if (card.state !== "accepted" || !card.resultRef) continue;
      const made = card.resultRef.entityId;
      if (card.kind === "task") {
        const id = ctx.db.normalizeId("tasks", made);
        const task = id ? await ctx.db.get(id) : null;
        if (task && !task.threadId) await ctx.runMutation(internal.tasks.upsert, { actor: OWNER, id: made, thread: slug });
      } else if (card.kind === "event") {
        const id = ctx.db.normalizeId("calendarEvents", made);
        const event = id ? await ctx.db.get(id) : null;
        if (event && !event.threadId) await ctx.runMutation(internal.agenda.upsertEvent, { actor: OWNER, id: made, thread: slug });
      } else if (card.kind === "note") {
        const id = ctx.db.normalizeId("knowledge", made);
        if (id && (await ctx.db.get(id))) {
          await ctx.runMutation(internal.knowledge.upsert, { actor: OWNER, id: made, about: [{ type: "thread", id: slug }] });
        }
      }
    }
  }
}

async function setCard(ctx: MutationCtx, message: Doc<"chatMessages">, cardId: string, change: Partial<Card>) {
  await ctx.db.patch(message._id, {
    cards: (message.cards ?? []).map((card) => (card.cardId === cardId ? { ...card, ...change } : card)),
  });
}
