import { actorLabel, dayBounds, localDate, type Actor } from "@skippy/shared";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { eventsBetween, liveRecurrences, readAgenda, shiftDay } from "./agenda";
import { listAreas } from "./areas";
import { latestBriefing, latestReview } from "./briefing";
import { listCaptures } from "./captures";
import { openFlags, resolveFlag as closeFlag } from "./flags";
import { fileOnCapture, filesOn, presentFile } from "./files";
import { readIngestion } from "./ingestion";
import { notify } from "./push";
import { remindArg } from "./reminders";
import { findEntity } from "./lib/entities";
import { waitingOnOwner } from "./components";
import { listThreads, plansDueSoon, threadBoard, readThread } from "./threads";
import { readToday, recentActivity } from "./read";
import {
  captureIntent,
  claudeHome,
  entityType,
  ingestSource,
  commitment,
  eventStatus,
  phaseStatus,
  componentKind,
  componentState,
  threadFinish,
  threadHealth,
  threadKindSent,
  threadStatus,
  recurrenceRule,
  recurrenceStatus,
  taskStatus,
} from "./schema";
import { presentTask } from "./tasks";
import { DEFAULT_SETTINGS, getSettings, iso, refuse } from "./lib/common";
import { areaNames } from "./lib/areas";

/**
 * What the web app reads and changes for the person signed in to it. These,
 * with the Memory page's functions in `viewerMemory.ts`, are the only public
 * functions besides the gateway. Each one checks the sign-in
 * itself: the owner gets data, anyone else is refused, and nothing is ever
 * created for them.
 *
 * A change made here runs the same internal function an agent's tool runs, so
 * the same rules apply and the activity log shows it, with the owner as the actor.
 *
 * Convex has already checked that the sign-in is a Clerk session for this app
 * (see `auth.config.ts`), so `subject` is a Clerk user ID that can be trusted.
 *
 * Queries that depend on the time take it as `now` from the page. A query that
 * read the clock itself would keep showing yesterday's answer after midnight,
 * because Convex only reruns a query when its data or arguments change.
 */

export type Viewer = "signed_out" | "not_owner" | "owner";

async function whoIsLooking(ctx: QueryCtx | MutationCtx): Promise<Viewer> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return "signed_out";
  const owner = process.env.SKIPPY_OWNER_CLERK_USER_ID;
  if (!owner) throw new ConvexError({ code: "viewer_not_configured" });
  // One owner. An account that is not the owner is refused, never created.
  return identity.subject === owner ? "owner" : "not_owner";
}

export async function requireOwner(ctx: QueryCtx | MutationCtx): Promise<void> {
  const viewer = await whoIsLooking(ctx);
  if (viewer === "signed_out") throw new ConvexError({ code: "not_signed_in" });
  if (viewer === "not_owner") throw new ConvexError({ code: "account_not_authorized" });
}

/** Lets the page tell a stranger from the owner without showing either any data. */
export const me = query({
  args: {},
  handler: async (ctx) => ({ viewer: await whoIsLooking(ctx) }),
});

export const today = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    return await readToday(ctx, { now: args.now });
  },
});

/**
 * The seven days after today, for Home's Upcoming panel: events, recurrences
 * falling due, and open tasks placed by their deadline, or by the day they are
 * planned for when they have none.
 */
export const upcoming = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const settings = await getSettings(ctx);
    const today = localDate(args.now, settings.timeZone);
    return await readAgenda(ctx, { from: shiftDay(today, 1), days: 7, now: args.now });
  },
});

/** How long the mini can go without saying "alive" before Home mentions it. */
const MINI_AWAY_MS = 5 * 60_000;
const DAY = 24 * 60 * 60_000;

/**
 * The short list at the top of Home: what will not move until the owner does
 * something. Worked out from what is stored, with no model involved. Tasks are
 * not here: Today lists the overdue and the waiting.
 */
/**
 * The top of Home: what needs the owner. First what a pass or a chat flagged,
 * each with links back to where it came from; then every component that is
 * waiting on them, with its question; then a Thread that is blocked
 * or at risk, one line for the Threads gone quiet, a pass that failed and the
 * mini not answering.
 */
export const needsYou = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    type Item =
      | ({ kind: "flag" } & Awaited<ReturnType<typeof openFlags>>[number])
      | ({ kind: "component"; componentKind: Doc<"components">["kind"] } & Omit<Awaited<ReturnType<typeof waitingOnOwner>>[number], "kind">)
      | { kind: "plan_due"; slug: string; title: string; date: string; open: number }
      | { kind: "thread_health"; slug: string; title: string; health: "blocked" | "at_risk"; note?: string; since?: string }
      | { kind: "threads_quiet"; count: number; titles: string[] }
      | { kind: "pass_failed"; pass?: string; at: string; note?: string }
      | { kind: "mini_away"; since: string };
    const items: Item[] = (await openFlags(ctx, args.now)).map((flag) => ({ kind: "flag" as const, ...flag }));
    // A component that asks the owner something, or has a shortlist or a draft ready for them.
    for (const { kind, ...waiting } of await waitingOnOwner(ctx)) items.push({ kind: "component", componentKind: kind, ...waiting });
    // A Thread close to its fixed date with things still to arrange.
    for (const plan of await plansDueSoon(ctx, args.now)) items.push({ kind: "plan_due", ...plan });
    const { threads: active } = await listThreads(ctx, { status: "active", now: args.now });
    const troubled = active.filter((thread) => thread.health === "blocked" || thread.health === "at_risk");
    // Blocked first, then at risk.
    troubled.sort((a, b) => (a.health === "blocked" ? 0 : 1) - (b.health === "blocked" ? 0 : 1));
    for (const thread of troubled) {
      items.push({
        kind: "thread_health",
        slug: thread.slug,
        title: thread.title,
        health: thread.health as "blocked" | "at_risk",
        ...(thread.statusNote ? { note: thread.statusNote } : {}),
        ...(thread.statusUpdatedAt ? { since: thread.statusUpdatedAt } : {}),
      });
    }
    // The quiet ones can be many, so they make one line.
    const quiet = active.filter((thread) => thread.stale && !troubled.includes(thread));
    if (quiet.length > 0) items.push({ kind: "threads_quiet", count: quiet.length, titles: quiet.slice(0, 3).map((thread) => thread.title) });

    const lastRun = await ctx.db.query("ingestionRuns").withIndex("by_started").order("desc").first();
    if (lastRun?.status === "failed" && args.now - lastRun.startedAt < DAY) {
      items.push({
        kind: "pass_failed",
        ...(lastRun.pass ? { pass: lastRun.pass } : {}),
        at: new Date(lastRun.startedAt).toISOString(),
        ...(lastRun.note ? { note: lastRun.note } : {}),
      });
    }
    const hosts = await ctx.db.query("agentHosts").collect();
    if (hosts.length > 0) {
      const seen = Math.max(...hosts.map((host) => host.lastSeenAt));
      if (args.now - seen > MINI_AWAY_MS) items.push({ kind: "mini_away", since: new Date(seen).toISOString() });
    }
    return { items };
  },
});

/** The owner ticks off or dismisses something on "Needs you". */
export const resolveFlag = mutation({
  args: { id: v.id("flags"), status: v.union(v.literal("done"), v.literal("dismissed")) },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const flag = await ctx.db.get(args.id);
    if (!flag) throw refuse("not_found", "That is no longer on the list.");
    return { changed: await closeFlag(ctx, flag, args.status, OWNER, Date.now()) };
  },
});

export const threads = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    return await listThreads(ctx, { now: args.now });
  },
});

export const activity = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const limit = Math.min(Math.max(Math.floor(args.limit ?? 20), 1), 100);
    return { events: await recentActivity(ctx, limit) };
  },
});

/** The activity log for its own page: newest first, optionally only the owner's lines or only agents'. */
export const activityLog = query({
  args: { limit: v.optional(v.number()), who: v.optional(v.union(v.literal("owner"), v.literal("agents"))) },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const limit = Math.min(Math.max(Math.floor(args.limit ?? 50), 1), 500);
    const wanted = (event: Doc<"activityEvents">) =>
      args.who === undefined || (args.who === "owner" ? event.actor.kind === "user" : event.actor.kind === "agent");
    // Read a little past the limit to learn whether there is more to show.
    const rows = await ctx.db.query("activityEvents").withIndex("by_at").order("desc").take(args.who ? 3000 : limit + 1);
    const matching = rows.filter(wanted);
    return {
      events: await Promise.all(
        matching.slice(0, limit).map(async (event) => ({
          id: event._id,
          at: new Date(event.at).toISOString(),
          by: actorLabel(event.actor),
          type: event.activityType,
          summary: event.summary,
          thread: await threadOf(ctx, event.entityRef),
        })),
      ),
      more: matching.length > limit,
    };
  },
});

/** Every open task, for the Agenda page, with the owner's "today" so the page can sort them into days. */
export const openTasks = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const settings = await getSettings(ctx);
    const areas = await areaNames(ctx);
    const slugs = new Map<Id<"threads">, string | undefined>();
    const tasks = [];
    for (const status of ["in_progress", "todo", "waiting"] as const) {
      const rows = await ctx.db
        .query("tasks")
        .withIndex("by_status", (q) => q.eq("status", status))
        .collect();
      for (const row of rows) {
        if (row.threadId && !slugs.has(row.threadId)) slugs.set(row.threadId, (await ctx.db.get(row.threadId))?.slug);
        tasks.push(presentTask(row, row.threadId ? slugs.get(row.threadId) : undefined, settings.timeZone, areas));
      }
    }
    return { today: localDate(args.now, settings.timeZone), timeZone: settings.timeZone, tasks };
  },
});

export const settings = query({
  args: {},
  handler: async (ctx) => {
    await requireOwner(ctx);
    // The home address is only for the owner's own pages, so it is read here and not in getSettings, which agents' answers draw on.
    const row = await ctx.db.query("settings").first();
    return { ...(await getSettings(ctx)), homeAddress: row?.homeAddress };
  },
});

/** Every Thread, archived ones included, for the Threads board. */
export const board = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    return await threadBoard(ctx, { now: args.now });
  },
});

/** One Thread in full, or null when no Thread has that slug. */
export const thread = query({
  args: { slug: v.string(), now: v.number() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    try {
      return await readThread(ctx, { thread: args.slug, now: args.now });
    } catch (error) {
      if (error instanceof ConvexError && (error.data as { code?: unknown }).code === "not_found") return null;
      throw error;
    }
  },
});

/** The slug of the Thread an activity line belongs to, when it is about a Thread or one of its tasks. */
async function threadOf(ctx: QueryCtx, ref: Doc<"activityEvents">["entityRef"]): Promise<string | undefined> {
  if (!ref) return undefined;
  let threadId: Id<"threads"> | null | undefined;
  if (ref.entityType === "thread") threadId = ctx.db.normalizeId("threads", ref.entityId);
  else if (ref.entityType === "task") {
    const id = ctx.db.normalizeId("tasks", ref.entityId);
    threadId = id ? (await ctx.db.get(id))?.threadId : undefined;
  } else if (ref.entityType === "phase") {
    const id = ctx.db.normalizeId("phases", ref.entityId);
    threadId = id ? (await ctx.db.get(id))?.threadId : undefined;
  }
  return threadId ? (await ctx.db.get(threadId))?.slug : undefined;
}

const UNSEEN_LIMIT = 40;

/**
 * What agents recorded since the owner last marked the log as read, newest
 * first. The owner's own changes are left out: they already know about those.
 */
export const sinceLastLook = query({
  args: {},
  handler: async (ctx) => {
    await requireOwner(ctx);
    const seenAt = (await ctx.db.query("viewerState").first())?.activitySeenAt ?? 0;
    const rows = await ctx.db
      .query("activityEvents")
      .withIndex("by_at", (q) => q.gt("at", seenAt))
      .order("desc")
      .take(500);
    const fromAgents = rows.filter((event) => event.actor.kind === "agent");
    const shown = fromAgents.slice(0, UNSEEN_LIMIT);
    return {
      seenAt: seenAt === 0 ? undefined : iso(seenAt),
      /** Pass this to `markSeen` to clear the list. */
      newestAt: fromAgents[0]?.at,
      count: fromAgents.length,
      events: await Promise.all(
        shown.map(async (event) => ({
          id: event._id,
          at: new Date(event.at).toISOString(),
          by: actorLabel(event.actor),
          type: event.activityType,
          summary: event.summary,
          thread: await threadOf(ctx, event.entityRef),
        })),
      ),
    };
  },
});

/** One task with what the details view needs: its Thread's phases and its own history. */
export const task = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const id = ctx.db.normalizeId("tasks", args.id);
    const found = id ? await ctx.db.get(id) : null;
    if (!found) return null;
    const settings = await getSettings(ctx);
    const areas = await areaNames(ctx);
    const thread = found.threadId ? await ctx.db.get(found.threadId) : null;
    const history = await ctx.db
      .query("activityEvents")
      .withIndex("by_entity", (q) => q.eq("entityRef.entityId", found._id))
      .order("desc")
      .take(10);
    return {
      task: presentTask(found, thread?.slug, settings.timeZone, areas),
      threadTitle: thread?.title,
      history: history.map((event) => ({
        id: event._id,
        at: new Date(event.at).toISOString(),
        by: actorLabel(event.actor),
        summary: event.summary,
      })),
    };
  },
});

// Changes. The owner is the actor on each one.

/** Marks the activity log as read up to a point. It never moves backwards. */
export const markSeen = mutation({
  args: { through: v.number() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const through = Math.min(args.through, Date.now());
    const row = await ctx.db.query("viewerState").first();
    if (!row) await ctx.db.insert("viewerState", { activitySeenAt: through });
    else if (through > row.activitySeenAt) await ctx.db.patch(row._id, { activitySeenAt: through });
    return null;
  },
});

export const OWNER: Actor = { kind: "user" };
const nullable = <T extends Parameters<typeof v.optional>[0]>(validator: T) => v.optional(v.union(validator, v.null()));

/** Adds a task, or changes one when `id` is given. Only the fields passed change; null clears one. */
export const saveTask = mutation({
  args: {
    id: v.optional(v.string()),
    title: v.optional(v.string()),
    description: nullable(v.string()),
    status: v.optional(taskStatus),
    thread: nullable(v.string()),
    area: nullable(v.string()),
    phaseId: nullable(v.string()),
    commitment: nullable(commitment),
    dueAt: nullable(v.string()),
    scheduledFor: nullable(v.string()),
    waitingOn: nullable(v.string()),
    location: nullable(v.string()),
    remindMinutes: remindArg,
  },
  handler: async (ctx, args): Promise<{ created: boolean; changed: boolean }> => {
    await requireOwner(ctx);
    const result = await ctx.runMutation(internal.tasks.upsert, { actor: OWNER, ...args });
    return { created: result.created, changed: result.changed };
  },
});

/**
 * What Settings shows about the machinery: the Mac mini's chat runner, when
 * each scheduled job last did something, and which clients have written.
 */
export const system = query({
  args: {},
  handler: async (ctx) => {
    await requireOwner(ctx);
    const at = (value: number | undefined) => (value === undefined ? undefined : new Date(value).toISOString());
    const hosts = await ctx.db.query("agentHosts").collect();
    const lastRun = await ctx.db.query("ingestionRuns").withIndex("by_started").order("desc").first();
    const briefings = await ctx.db.query("briefings").withIndex("by_date").order("desc").take(40);
    const daily = briefings.find((entry) => entry.kind === undefined);
    const weekly = briefings.find((entry) => entry.kind === "weekly");
    const swept = (await ctx.db.query("threads").collect()).reduce<number | undefined>(
      (latest, thread) => (thread.lastSweptAt !== undefined && thread.lastSweptAt > (latest ?? 0) ? thread.lastSweptAt : latest),
      undefined,
    );
    // Every client that has written lately, newest first. Reads leave no trace, so a client that only reads is not here.
    const clients = new Map<string, { clientId: string; harness: string; surfaces: string[]; lastWriteAt: string }>();
    for (const event of await ctx.db.query("activityEvents").withIndex("by_at").order("desc").take(1500)) {
      if (event.actor.kind !== "agent") continue;
      const seen = clients.get(event.actor.clientId);
      const surface = event.actor.surface;
      if (!seen) {
        clients.set(event.actor.clientId, {
          clientId: event.actor.clientId,
          harness: actorLabel(event.actor),
          surfaces: surface ? [surface] : [],
          lastWriteAt: new Date(event.at).toISOString(),
        });
      } else if (surface && !seen.surfaces.includes(surface)) seen.surfaces.push(surface);
    }
    return {
      /** The address a new client is given. Not a secret. */
      mcpUrl: process.env.SKIPPY_MCP_RESOURCE_URL ?? null,
      runnerTokenSet: Boolean(process.env.SKIPPY_RUNNER_TOKEN_SHA256),
      mini: hosts.map((host) => ({ host: host.host, lastSeenAt: new Date(host.lastSeenAt).toISOString(), version: host.version })),
      jobs: {
        ingestion: lastRun ? { pass: lastRun.pass, status: lastRun.status, startedAt: at(lastRun.startedAt)!, finishedAt: at(lastRun.finishedAt) } : null,
        briefing: daily ? { date: daily.date, writtenAt: at(daily.updatedAt)! } : null,
        review: weekly ? { date: weekly.date, writtenAt: at(weekly.updatedAt)! } : null,
        /** The sweep's marker moves only when it writes a report, so this is its last report, not its last run. */
        sweepReportAt: at(swept),
      },
      clients: [...clients.values()],
    };
  },
});

/** The areas of life, in the owner's order, with how much sits in each. */
export const areas = query({
  args: {},
  handler: async (ctx) => {
    await requireOwner(ctx);
    return await listAreas(ctx);
  },
});

/** Adds an area, or renames the one whose id is given. */
export const saveArea = mutation({
  args: { id: v.optional(v.string()), name: v.string() },
  handler: async (ctx, args): Promise<{ id: string; changed: boolean }> => {
    await requireOwner(ctx);
    return await ctx.runMutation(internal.areas.upsert, { actor: OWNER, ...args });
  },
});

export const moveArea = mutation({
  args: { id: v.string(), direction: v.union(v.literal("up"), v.literal("down")) },
  handler: async (ctx, args): Promise<{ changed: boolean }> => {
    await requireOwner(ctx);
    return await ctx.runMutation(internal.areas.move, { actor: OWNER, ...args });
  },
});

/** Removes an area. Its tasks and recurrences stay, with no area. */
export const removeArea = mutation({
  args: { id: v.string() },
  handler: async (ctx, args): Promise<{ cleared: number }> => {
    await requireOwner(ctx);
    return await ctx.runMutation(internal.areas.remove, { actor: OWNER, ...args });
  },
});

/** Changes a Thread. Only the fields passed change; null clears one. */
export const saveThread = mutation({
  args: {
    slug: v.string(),
    title: v.optional(v.string()),
    summary: nullable(v.string()),
    description: nullable(v.string()),
    kind: v.optional(threadKindSent),
    finish: v.optional(threadFinish),
    roughDate: nullable(v.string()),
    budget: nullable(v.number()),
    status: v.optional(threadStatus),
    health: nullable(threadHealth),
    claudeHome: nullable(claudeHome),
    targetDate: nullable(v.string()),
    notesPad: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<{ changed: boolean }> => {
    await requireOwner(ctx);
    // The slug must name a Thread that exists: the page never creates one by accident.
    await readThread(ctx, { thread: args.slug, now: Date.now() });
    const result = await ctx.runMutation(internal.threads.upsert, { actor: OWNER, ...args });
    return { changed: result.changed };
  },
});

/** Adds a Thread. A title already in use is refused, the same as for an agent. */
export const createThread = mutation({
  args: {
    title: v.string(),
    summary: v.optional(v.string()),
    kind: v.optional(threadKindSent),
    finish: v.optional(threadFinish),
    targetDate: v.optional(v.string()),
    roughDate: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<{ slug: string }> => {
    await requireOwner(ctx);
    const result = await ctx.runMutation(internal.threads.upsert, { actor: OWNER, ...args });
    return { slug: result.thread.slug };
  },
});

/**
 * Adds a component to a Thread, or changes one: its words, where it stands,
 * what it costs, when it is. Choosing a candidate settles a decision or a
 * question and commits anything else; `chosen: null` takes the choice back.
 */
export const saveComponent = mutation({
  args: {
    id: v.optional(v.string()),
    thread: v.optional(v.string()),
    parent: nullable(v.string()),
    kind: v.optional(componentKind),
    title: v.optional(v.string()),
    state: v.optional(componentState),
    body: nullable(v.string()),
    startAt: nullable(v.string()),
    endAt: nullable(v.string()),
    location: nullable(v.string()),
    planned: nullable(v.number()),
    spent: nullable(v.number()),
    url: nullable(v.string()),
    chosen: nullable(v.string()),
    why: nullable(v.string()),
    who: nullable(v.string()),
    value: nullable(v.string()),
    repeats: nullable(v.string()),
    reply: nullable(v.string()),
    pausedUntil: nullable(v.string()),
    nudged: v.optional(v.boolean()),
    marks: nullable(v.array(v.string())),
    stages: nullable(v.array(v.string())),
    items: nullable(
      v.array(
        v.object({
          id: v.optional(v.string()),
          text: v.string(),
          done: v.optional(v.boolean()),
          at: v.optional(v.string()),
          value: v.optional(v.number()),
          stage: v.optional(v.string()),
        }),
      ),
    ),
  },
  handler: async (ctx, args): Promise<{ id: string }> => {
    await requireOwner(ctx);
    const result = await ctx.runMutation(internal.components.upsert, { actor: OWNER, ...args });
    return { id: result.component.id };
  },
});

/** Adds something a component is weighing, changes it, or takes it off. */
export const saveCandidate = mutation({
  args: {
    component: v.string(),
    id: v.optional(v.string()),
    title: v.optional(v.string()),
    details: nullable(v.string()),
    url: nullable(v.string()),
    price: nullable(v.number()),
    remove: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<void> => {
    await requireOwner(ctx);
    await ctx.runMutation(internal.components.upsertCandidate, { actor: OWNER, ...args });
  },
});

/** Removes a component for good. To keep it out of the way but on file, set its state to dropped instead. */
export const removeComponent = mutation({
  args: { id: v.string() },
  handler: async (ctx, args): Promise<void> => {
    await requireOwner(ctx);
    await ctx.runMutation(internal.components.remove, { actor: OWNER, id: args.id });
  },
});

/** Adds a phase to a Thread, or changes one when `id` is given. */
export const savePhase = mutation({
  args: {
    id: v.optional(v.string()),
    thread: v.optional(v.string()),
    title: v.optional(v.string()),
    description: nullable(v.string()),
    status: v.optional(phaseStatus),
  },
  handler: async (ctx, args): Promise<{ changed: boolean }> => {
    await requireOwner(ctx);
    const { id, thread, title, description, status } = args;
    if (id !== undefined) {
      const result = await ctx.runMutation(internal.threads.updatePhase, { actor: OWNER, id, title, description, status });
      return { changed: result.changed };
    }
    if (thread === undefined || title === undefined) {
      throw refuse("invalid_arguments", "A new phase needs a Thread and a title.");
    }
    await ctx.runMutation(internal.threads.createPhase, {
      actor: OWNER,
      thread,
      title,
      ...(description ? { description } : {}),
      ...(status ? { status } : {}),
    });
    return { changed: true };
  },
});

/** Moves a phase one place earlier or later in its Thread's plan. */
export const movePhase = mutation({
  args: { id: v.string(), direction: v.union(v.literal("up"), v.literal("down")) },
  handler: async (ctx, args): Promise<{ changed: boolean }> => {
    await requireOwner(ctx);
    const result = await ctx.runMutation(internal.threads.movePhase, { actor: OWNER, ...args });
    return { changed: result.changed };
  },
});

/** Deletes a phase. Its tasks stay in the Thread. */
export const removePhase = mutation({
  args: { id: v.string() },
  handler: async (ctx, args): Promise<{ tasksKept: number }> => {
    await requireOwner(ctx);
    const result = await ctx.runMutation(internal.threads.removePhase, { actor: OWNER, id: args.id });
    return { tasksKept: result.tasksKept };
  },
});

/** Deletes a task for good. There is no agent tool for this: only the owner can. */
export const deleteTask = mutation({
  args: { id: v.string() },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    await ctx.runMutation(internal.tasks.remove, { actor: OWNER, id: args.id });
    return null;
  },
});

/** Events from today on and every recurrence that is not retired, for the Agenda page. */
export const calendar = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const settings = await getSettings(ctx);
    const today = localDate(args.now, settings.timeZone);
    const start = dayBounds(today, settings.timeZone).start;
    return {
      today,
      events: await eventsBetween(ctx, start, start + 366 * 86_400_000, settings.timeZone),
      recurrences: await liveRecurrences(ctx, today),
    };
  },
});

/** Adds an event, or changes one when `id` is given. Only the fields passed change; null clears one. */
export const saveEvent = mutation({
  args: {
    id: v.optional(v.string()),
    title: v.optional(v.string()),
    description: nullable(v.string()),
    location: nullable(v.string()),
    startAt: v.optional(v.string()),
    endAt: nullable(v.string()),
    allDay: v.optional(v.boolean()),
    status: v.optional(eventStatus),
    thread: nullable(v.string()),
    remindMinutes: remindArg,
  },
  handler: async (ctx, args): Promise<{ id: string; changed: boolean }> => {
    await requireOwner(ctx);
    const result = await ctx.runMutation(internal.agenda.upsertEvent, { actor: OWNER, ...args });
    return { id: result.event.id, changed: result.changed };
  },
});

/** Ticks an event off before it is over, or takes the tick away. Google copies too. */
export const markEventDone = mutation({
  args: { id: v.string(), done: v.boolean() },
  handler: async (ctx, args): Promise<{ changed: boolean }> => {
    await requireOwner(ctx);
    const result = await ctx.runMutation(internal.agenda.markEventDone, { actor: OWNER, ...args });
    return { changed: result.changed };
  },
});

/** Adds something that recurs, or changes one when `id` is given. */
export const saveRecurrence = mutation({
  args: {
    id: v.optional(v.string()),
    title: v.optional(v.string()),
    description: nullable(v.string()),
    rule: v.optional(recurrenceRule),
    anchor: v.optional(v.union(v.literal("schedule"), v.literal("completion"))),
    leadTimeDays: nullable(v.number()),
    status: v.optional(recurrenceStatus),
    nextDue: v.optional(v.string()),
    area: nullable(v.string()),
  },
  handler: async (ctx, args): Promise<{ id: string; changed: boolean }> => {
    await requireOwner(ctx);
    const result = await ctx.runMutation(internal.agenda.upsertRecurrence, { actor: OWNER, ...args });
    return { id: result.recurrence.id, changed: result.changed };
  },
});

/** Marks one round of a recurrence done or skipped. `due` is the round the page was showing. */
export const completeRecurrence = mutation({
  args: { id: v.string(), due: v.string(), skip: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<{ changed: boolean; nextDue: string }> => {
    await requireOwner(ctx);
    const result = await ctx.runMutation(internal.agenda.completeRecurrence, { actor: OWNER, ...args });
    return { changed: result.changed, nextDue: result.recurrence.nextDue };
  },
});

/** The inbox for Home: what waits to be filed, what is being held, and the last few dealt with. */
export const captures = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const [pending, held, filed, discarded] = await Promise.all([
      listCaptures(ctx, { now: args.now, limit: 50, withLinks: true }),
      listCaptures(ctx, { now: args.now, intent: "hold", limit: 50, withLinks: true }),
      listCaptures(ctx, { now: args.now, status: "processed", limit: 5 }),
      listCaptures(ctx, { now: args.now, status: "discarded", limit: 5 }),
    ]);
    return {
      pending: pending.captures,
      morePending: pending.more,
      held: held.captures,
      recent: [...filed.captures, ...discarded.captures].sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "")).slice(0, 5),
    };
  },
});

/** Drops something into the inbox: text, a file, or both. Text that is only a web address is kept as a link. */
export const addCapture = mutation({
  args: {
    text: v.optional(v.string()),
    intent: v.optional(captureIntent),
    about: v.optional(v.object({ type: entityType, id: v.string() })),
    file: v.optional(v.object({ storageId: v.id("_storage"), fileName: v.string() })),
  },
  handler: async (ctx, args): Promise<{ id: string }> => {
    await requireOwner(ctx);
    const result = await ctx.runMutation(internal.captures.add, { actor: OWNER, ...args });
    return { id: result.capture.id };
  },
});

// Files. An upload is two steps: the page asks for a one-time address, sends the bytes there, then says what they are.

/** A one-time address the owner's browser can send one file to. */
export const uploadUrl = mutation({
  args: {},
  handler: async (ctx): Promise<string> => {
    await requireOwner(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

/** Attaches an uploaded file to a record: a Thread (by slug), a task, a note, a person… */
export const addFile = mutation({
  args: {
    storageId: v.id("_storage"),
    fileName: v.string(),
    note: v.optional(v.string()),
    to: v.object({ type: entityType, id: v.string() }),
  },
  handler: async (ctx, args): Promise<{ id: string }> => {
    await requireOwner(ctx);
    const result = await ctx.runMutation(internal.files.attach, { actor: OWNER, ...args });
    return { id: result.file.id };
  },
});

/** The files on a record, newest first, each with a link the owner's browser can open. */
export const files = query({
  args: { type: entityType, id: v.string() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const entity = await findEntity(ctx, args.type, args.id);
    if (!entity) return { files: [] };
    const rows = (await filesOn(ctx, entity.ref.entityId)).sort((a, b) => b._creationTime - a._creationTime);
    return { files: await Promise.all(rows.map((row) => presentFile(ctx, row))) };
  },
});

/** Deletes a file for good. There is no agent tool for this: only the owner can. */
export const removeFile = mutation({
  args: { id: v.string() },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    await ctx.runMutation(internal.files.remove, { actor: OWNER, id: args.id });
    return null;
  },
});

/** Files a capture as a task, or as a note, link or memory, and marks it dealt with. */
export const fileCapture = mutation({
  args: { id: v.string(), as: v.union(v.literal("task"), v.literal("note"), v.literal("link"), v.literal("memory")) },
  handler: async (ctx, args): Promise<{ type: "task" | "knowledge"; id: string }> => {
    await requireOwner(ctx);
    const id = ctx.db.normalizeId("captures", args.id);
    const capture = id ? await ctx.db.get(id) : null;
    if (!capture || capture.status !== "pending") throw refuse("not_found", "That capture is no longer waiting.");
    if (capture.intent === "hold") throw refuse("invalid_arguments", "A held capture is not filed. Clear it when you are done with it.");
    const lines = (capture.text ?? "").trim().split("\n");
    // A capture that is only a file is named after the file.
    const first = lines[0]?.trim() || ((await fileOnCapture(ctx, capture._id))?.fileName ?? "");
    const rest = lines.slice(1).join("\n").trim();
    // What the capture was made about carries over: a task joins that Thread, anything else is linked to it.
    const about = capture.about ? await findEntity(ctx, capture.about.entityType, capture.about.entityId) : null;
    const aboutThread = about?.ref.entityType === "thread" ? about.publicId : undefined;
    let made: { type: "task" | "knowledge"; id: string };
    if (args.as === "task") {
      const description = [rest, capture.url].filter(Boolean).join("\n\n");
      const result = await ctx.runMutation(internal.tasks.upsert, {
        actor: OWNER,
        title: (first || capture.url || "").slice(0, 200),
        ...(description ? { description } : {}),
        ...(aboutThread ? { thread: aboutThread } : {}),
      });
      made = { type: "task", id: result.task.id };
      if (about && !aboutThread) {
        await ctx.runMutation(internal.links.link, {
          actor: OWNER,
          from: made,
          relation: "related_to",
          to: { type: about.ref.entityType, id: about.publicId },
        });
      }
    } else {
      if (args.as === "link" && !capture.url) throw refuse("invalid_arguments", "That capture has no web address, so it cannot be a link.");
      // A one-line capture is all title; a longer one keeps its text whole and takes its title from the first line.
      const result = await ctx.runMutation(internal.knowledge.upsert, {
        actor: OWNER,
        kind: args.as,
        ...(capture.text && (rest || first.length > 120) ? { body: capture.text } : first ? { title: first.slice(0, 200) } : {}),
        ...(capture.url ? { url: capture.url } : {}),
        ...(about ? { about: [{ type: about.ref.entityType, id: about.publicId }] } : {}),
      });
      made = { type: "knowledge", id: result.knowledge.id };
    }
    await ctx.runMutation(internal.captures.resolve, { actor: OWNER, id: args.id, outcome: "processed", results: [made] });
    return made;
  },
});

/** Discards a capture, or clears a held one. */
export const discardCapture = mutation({
  args: { id: v.string() },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    await ctx.runMutation(internal.captures.resolve, { actor: OWNER, id: args.id, outcome: "discarded" });
    return null;
  },
});

// The briefing, and notifications.

/** The latest morning note, or null before the first one. `isToday` says whether it is today's. */
export const briefing = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const briefing = await latestBriefing(ctx, args.now);
    if (briefing?.isToday) return briefing;
    // No note for today yet. If the last pass failed, that is why: say so.
    const last = await ctx.db.query("ingestionRuns").withIndex("by_started").order("desc").first();
    const problem =
      last?.status === "failed" ? { pass: last.pass ?? null, note: last.note ?? null, at: iso(last.finishedAt ?? last.startedAt)! } : null;
    if (!briefing) return problem ? { problem } : null;
    return { ...briefing, problem };
  },
});

/** This week's review, or null when there is none or it is more than eight days old. */
export const weeklyReview = query({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    return await latestReview(ctx, args.now);
  },
});

/** What the Settings page needs to turn notifications on: the public key, the devices, and what was sent lately. */
export const notifications = query({
  args: {},
  handler: async (ctx) => {
    await requireOwner(ctx);
    const devices = await ctx.db.query("pushSubscriptions").collect();
    const recent = await ctx.db.query("notificationDeliveries").withIndex("by_created").order("desc").take(6);
    return {
      /** Missing until the push keys are set on the server. */
      publicKey: process.env.VAPID_PUBLIC_KEY ?? null,
      devices: devices.filter((device) => device.enabled).map((device) => ({ endpoint: device.endpoint, userAgent: device.userAgent })),
      recent: recent.map((delivery) => ({
        id: delivery._id,
        title: delivery.title,
        body: delivery.body,
        status: delivery.status,
        reason: delivery.reason,
        at: new Date(delivery.createdAt).toISOString(),
      })),
    };
  },
});

/** Remembers a device that asked for notifications. The same device asking again is one device. */
export const savePushSubscription = mutation({
  args: { endpoint: v.string(), p256dh: v.string(), auth: v.string(), userAgent: v.optional(v.string()) },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    if (!/^https:\/\//.test(args.endpoint)) throw refuse("invalid_arguments", "That is not a push address.");
    const existing = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .first();
    const userAgent = args.userAgent?.slice(0, 300);
    if (existing) await ctx.db.patch(existing._id, { p256dh: args.p256dh, auth: args.auth, enabled: true, ...(userAgent ? { userAgent } : {}) });
    else await ctx.db.insert("pushSubscriptions", { endpoint: args.endpoint, p256dh: args.p256dh, auth: args.auth, enabled: true, createdAt: Date.now(), ...(userAgent ? { userAgent } : {}) });
    return null;
  },
});

/** Forgets a device, when notifications are turned off on it. */
export const removePushSubscription = mutation({
  args: { endpoint: v.string() },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    const existing = await ctx.db
      .query("pushSubscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .first();
    if (existing) await ctx.db.delete(existing._id);
    return null;
  },
});

/** Sends a test notification to every device, quiet hours or not. */
export const sendTestNotification = mutation({
  args: {},
  handler: async (ctx): Promise<{ status: string; reason?: string }> => {
    await requireOwner(ctx);
    return await notify(ctx, {
      dedupeKey: `test:${Date.now()}`,
      type: "test",
      title: "Skippy OS",
      body: "Notifications work on this device.",
      url: "/settings",
      evenInQuietHours: true,
    });
  },
});

// Ingestion: what each pass made, the way to take it back, and the rules passes follow.

/** The latest ingestion passes with what each made, when each source was last read, and the rules. */
export const ingestion = query({
  args: { runs: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    return await readIngestion(ctx, args);
  },
});

/**
 * Takes back something ingestion made. A reason becomes a rule for later
 * passes. Answers `needsConfirm` when the record has been changed by the owner
 * since, so the page can ask before deleting it.
 */
export const undoIngested = mutation({
  args: { receiptId: v.string(), reason: v.optional(v.string()), force: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<{ undone: boolean; needsConfirm?: string }> => {
    await requireOwner(ctx);
    try {
      const result = await ctx.runMutation(internal.ingestion.undo, { actor: OWNER, ...args });
      return { undone: result.undone };
    } catch (error) {
      const data = error instanceof ConvexError ? (error.data as { code?: unknown; message?: unknown }) : undefined;
      if (data?.code === "edited_since") return { undone: false, needsConfirm: String(data.message) };
      throw error;
    }
  },
});

/** Adds a rule or a block for ingestion, or changes one when `id` is given. */
export const saveIngestionRule = mutation({
  args: {
    id: v.optional(v.string()),
    kind: v.optional(v.union(v.literal("block"), v.literal("rule"))),
    source: v.optional(v.union(ingestSource, v.null())),
    text: v.optional(v.string()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    await ctx.runMutation(internal.ingestion.saveRule, { actor: OWNER, ...args });
    return null;
  },
});

export const removeIngestionRule = mutation({
  args: { id: v.string() },
  handler: async (ctx, args): Promise<null> => {
    await requireOwner(ctx);
    await ctx.runMutation(internal.ingestion.removeRule, { actor: OWNER, id: args.id });
    return null;
  },
});

/** Changes the owner-wide settings. Only the fields passed change. */
export const saveSettings = mutation({
  args: {
    timeZone: v.optional(v.string()),
    stalenessDays: v.optional(v.number()),
    quietFrom: v.optional(v.number()),
    quietTo: v.optional(v.number()),
    /** Null or blank clears it. */
    homeAddress: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx);
    const timeZone = args.timeZone?.trim();
    if (timeZone !== undefined) {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone });
      } catch {
        throw refuse("invalid_arguments", `"${timeZone}" is not a time zone. Use a name like America/New_York.`);
      }
    }
    const days = args.stalenessDays;
    if (days !== undefined && (!Number.isInteger(days) || days < 1 || days > 90)) {
      throw refuse("invalid_arguments", "The stale flag takes a whole number of days from 1 to 90.");
    }
    for (const hour of [args.quietFrom, args.quietTo]) {
      if (hour !== undefined && (!Number.isInteger(hour) || hour < 0 || hour > 23)) {
        throw refuse("invalid_arguments", "Quiet hours are whole hours from 0 to 23.");
      }
    }
    const row = await ctx.db.query("settings").first();
    const next = {
      timeZone: timeZone || row?.timeZone || DEFAULT_SETTINGS.timeZone,
      stalenessDays: days ?? row?.stalenessDays ?? DEFAULT_SETTINGS.stalenessDays,
      quietFrom: args.quietFrom ?? row?.quietFrom ?? DEFAULT_SETTINGS.quietFrom,
      quietTo: args.quietTo ?? row?.quietTo ?? DEFAULT_SETTINGS.quietTo,
      homeAddress: args.homeAddress === undefined ? row?.homeAddress : args.homeAddress?.trim().slice(0, 300) || undefined,
      updatedAt: Date.now(),
    };
    if (row) await ctx.db.patch(row._id, next);
    else await ctx.db.insert("settings", next);
    return { timeZone: next.timeZone, stalenessDays: next.stalenessDays, quietFrom: next.quietFrom, quietTo: next.quietTo };
  },
});
