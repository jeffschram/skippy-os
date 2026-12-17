import { actorLabel, type Actor } from "@skippy/shared";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import {
  buildPatch,
  cleanText,
  getSettings,
  iso,
  logActivity,
  refuse,
  requireText,
  showWhen,
  when,
} from "./lib/common";
import { describeFile, filesOn } from "./files";
import { detach } from "./lib/remove";
import { indexThread } from "./lib/searchIndex";
import { actor, claudeHome, phaseStatus, threadFinish, threadHealth, threadKindSent, threadStatus } from "./schema";
import { componentsOf, money, readComponents, tally } from "./components";
import { eventOverAt, presentEvent } from "./agenda";
import { presentTask } from "./tasks";
import { areaNames } from "./lib/areas";

/**
 * Thread operations. All are internal: they run only through `gateway.call`,
 * which has already checked the caller, or from the web app's own functions.
 */

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** How the nightly sweep signs the status reports it writes. */
export const SWEEP_REF = "nightly-sweep";
const DAY_MS = 86_400_000;
/** A description is a page or two, not a document store: files go in Files. */
const MAX_DESCRIPTION = 20_000;

function limitedText(value: string | null | undefined, field: string, max: number) {
  const text = cleanText(value);
  if (text && text.length > max) throw refuse("invalid_arguments", `${field} is limited to ${max} characters.`);
  return text;
}
const nullable = <T extends Parameters<typeof v.optional>[0]>(validator: T) => v.optional(v.union(validator, v.null()));

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

export async function threadBySlug(ctx: QueryCtx, slug: string): Promise<Doc<"threads">> {
  const thread = await ctx.db
    .query("threads")
    .withIndex("by_slug", (q) => q.eq("slug", slug.trim().toLowerCase()))
    .unique();
  if (!thread) throw refuse("not_found", `There is no Thread with the slug "${slug}". Use list_threads to see them.`);
  return thread;
}

export type Finish = "ongoing" | "date" | "tasks";

/** How a Thread ends. Undefined for code, which is a type of its own. */
export function finishOf(thread: Pick<Doc<"threads">, "kind" | "finish">): Finish | undefined {
  if (thread.kind === "code") return undefined;
  return thread.finish ?? "tasks";
}

/**
 * Where a Thread that ends on a date stands, worked out rather than set: an
 * intention until it has tasks or components, planning while a task is open
 * or a component is not yet committed, set once they all are, and happened
 * once its date has passed. Cancelled tasks, dropped components, notes and
 * groups do not count. Undefined for any other Thread.
 */
export type PlanStage = "intention" | "planning" | "set" | "happened";
export function planStage(thread: Doc<"threads">, tasks: Doc<"tasks">[], components: Doc<"components">[], now: number): PlanStage | undefined {
  if (finishOf(thread) !== "date") return undefined;
  if (thread.targetDate !== undefined && thread.targetDate < now) return "happened";
  const counted = tasks.filter((task) => task.status !== "cancelled");
  const parts = components.filter((component) => component.state !== "dropped" && component.kind !== "note" && component.kind !== "group");
  if (counted.length + parts.length === 0) return "intention";
  const open = counted.some((task) => task.status !== "done") || parts.some((component) => component.state !== "committed" && component.state !== "done");
  return open ? "planning" : "set";
}

/** How close a dated Thread's day must be, with tasks still open, for Home to say so. */
const PLAN_SOON_MS = 14 * DAY_MS;

/** Active Threads that end on a date within the next two weeks and still have tasks open, soonest first. */
export async function plansDueSoon(ctx: QueryCtx, now: number) {
  const settings = await getSettings(ctx);
  const plans = (
    await ctx.db
      .query("threads")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .collect()
  ).filter((thread) => finishOf(thread) === "date" && thread.targetDate !== undefined && thread.targetDate >= now && thread.targetDate - now <= PLAN_SOON_MS);
  const due = [];
  for (const plan of plans.sort((a, b) => a.targetDate! - b.targetDate!)) {
    const tasks = await ctx.db
      .query("tasks")
      .withIndex("by_thread", (q) => q.eq("threadId", plan._id))
      .collect();
    const open = tasks.filter((task) => task.status !== "done" && task.status !== "cancelled").length;
    if (open > 0) due.push({ slug: plan.slug, title: plan.title, date: showWhen(plan.targetDate, settings.timeZone)!.date, open });
  }
  return due;
}

export function presentThread(thread: Doc<"threads">, settings: { timeZone: string; stalenessDays: number }, now: number) {
  const daysSinceStatus =
    thread.statusUpdatedAt === undefined ? undefined : Math.floor((now - thread.statusUpdatedAt) / DAY_MS);
  // An active Thread is stale when nobody has reported on it within the threshold,
  // counting from when it was created if it has never had a report.
  const quietSince = thread.statusUpdatedAt ?? thread._creationTime;
  return {
    slug: thread.slug,
    title: thread.title,
    summary: thread.summary,
    kind: thread.kind,
    /** How it ends: "ongoing", "date" or "tasks". Not given for code. */
    finish: finishOf(thread),
    roughDate: thread.roughDate,
    /** What the owner first asked for, when it began as a request on Home. */
    request: thread.request,
    budget: thread.budget,
    status: thread.status,
    health: thread.health,
    claudeHome: thread.claudeHome,
    statusNote: thread.statusNote,
    statusUpdatedAt: iso(thread.statusUpdatedAt),
    statusUpdatedBy: thread.statusUpdatedBy ? actorLabel(thread.statusUpdatedBy) : undefined,
    daysSinceStatus,
    // A Thread with a fixed date works towards that instead, and an ongoing one has nothing to finish, so neither goes stale.
    stale:
      (finishOf(thread) ?? "tasks") === "tasks" && thread.status === "active" && now - quietSince > settings.stalenessDays * DAY_MS,
    targetDate: showWhen(thread.targetDate, settings.timeZone)?.date,
  };
}

export const upsert = internalMutation({
  args: {
    actor,
    slug: v.optional(v.string()),
    title: v.optional(v.string()),
    summary: nullable(v.string()),
    description: nullable(v.string()),
    kind: v.optional(threadKindSent),
    finish: v.optional(threadFinish),
    roughDate: nullable(v.string()),
    request: nullable(v.string()),
    budget: nullable(v.number()),
    status: v.optional(threadStatus),
    health: nullable(threadHealth),
    claudeHome: nullable(claudeHome),
    targetDate: nullable(v.string()),
    notesPad: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const settings = await getSettings(ctx);
    const slug = args.slug?.trim().toLowerCase();
    if (slug !== undefined && !SLUG.test(slug)) {
      throw refuse("invalid_arguments", "slug may hold only lowercase letters, digits and single hyphens.");
    }
    const fields = {
      title: args.title === undefined ? undefined : requireText(args.title, "title"),
      summary: cleanText(args.summary),
      description: limitedText(args.description, "description", MAX_DESCRIPTION),
      // "plan" is the older name for a general Thread that ends on a date.
      kind: args.kind === "plan" ? ("general" as const) : args.kind,
      finish: args.finish ?? (args.kind === "plan" ? ("date" as const) : undefined),
      roughDate: limitedText(args.roughDate, "roughDate", 100),
      request: limitedText(args.request, "request", 8000),
      budget: args.budget === undefined || args.budget === null ? args.budget : money(args.budget, "budget"),
      status: args.status,
      health: args.health,
      claudeHome: args.claudeHome,
      targetDate: when(args.targetDate, settings.timeZone, "end", "targetDate"),
      notesPad: args.notesPad,
    };

    const existing = slug
      ? await ctx.db
          .query("threads")
          .withIndex("by_slug", (q) => q.eq("slug", slug))
          .unique()
      : null;

    if (existing) {
      const { patch, diff } = buildPatch(existing, fields);
      if (Object.keys(patch).length === 0) {
        return { created: false, changed: false, thread: presentThread(existing, settings, now) };
      }
      await ctx.db.patch(existing._id, { ...patch, updatedBy: args.actor, updatedAt: now });
      await logActivity(ctx, {
        entityType: "thread",
        entityId: existing._id,
        activityType: "thread.updated",
        actor: args.actor,
        at: now,
        summary: `Updated Thread "${patch.title ?? existing.title}": ${Object.keys(diff).join(", ")}`,
        diff,
      });
      const updated = (await ctx.db.get(existing._id))!;
      await indexThread(ctx, updated);
      return { created: false, changed: true, thread: presentThread(updated, settings, now) };
    }

    const title = requireText(args.title, "title");
    const newSlug = slug ?? slugify(title);
    if (!SLUG.test(newSlug)) {
      throw refuse("invalid_arguments", "Could not make a slug from that title. Pass a slug as well.");
    }
    if (!slug) {
      const clash = await ctx.db
        .query("threads")
        .withIndex("by_slug", (q) => q.eq("slug", newSlug))
        .unique();
      if (clash) {
        throw refuse(
          "thread_exists",
          `A Thread with the slug "${newSlug}" already exists. Pass slug: "${newSlug}" to update it, or a different slug to make a new one.`,
        );
      }
    }
    const kind = fields.kind ?? "general";
    const id = await ctx.db.insert("threads", {
      title,
      slug: newSlug,
      kind,
      ...(kind === "general" && fields.finish ? { finish: fields.finish } : {}),
      ...(fields.roughDate ? { roughDate: fields.roughDate } : {}),
      ...(fields.request ? { request: fields.request } : {}),
      ...(typeof fields.budget === "number" ? { budget: fields.budget } : {}),
      status: fields.status ?? "active",
      notesPad: fields.notesPad ?? "",
      ...(fields.summary ? { summary: fields.summary } : {}),
      ...(fields.description ? { description: fields.description } : {}),
      ...(fields.health ? { health: fields.health } : {}),
      ...(fields.claudeHome ? { claudeHome: fields.claudeHome } : {}),
      ...(typeof fields.targetDate === "number" ? { targetDate: fields.targetDate } : {}),
      createdBy: args.actor,
      updatedBy: args.actor,
      updatedAt: now,
    });
    await logActivity(ctx, {
      entityType: "thread",
      entityId: id,
      activityType: "thread.created",
      actor: args.actor,
      at: now,
      summary: `Created Thread "${title}"`,
    });
    const created = (await ctx.db.get(id))!;
    await indexThread(ctx, created);
    return { created: true, changed: true, thread: presentThread(created, settings, now) };
  },
});

export const recordStatus = internalMutation({
  args: {
    actor,
    thread: v.string(),
    note: v.string(),
    health: v.optional(threadHealth),
    milestone: v.optional(v.string()),
    surface: v.optional(
      v.union(
        v.literal("web_chat"),
        v.literal("claude_project"),
        v.literal("claude_code"),
        v.literal("scheduled"),
      ),
    ),
    ref: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const settings = await getSettings(ctx);
    const thread = await threadBySlug(ctx, args.thread);
    const note = requireText(args.note, "note");
    const milestone = cleanText(args.milestone) ?? undefined;
    // An agent may say where it was working. A user actor has no surface.
    const reporter: Actor =
      args.actor.kind === "agent"
        ? {
            ...args.actor,
            ...(args.surface ? { surface: args.surface } : {}),
            ...(args.ref ? { ref: args.ref } : {}),
          }
        : args.actor;

    await ctx.db.insert("threadUpdates", {
      threadId: thread._id,
      note,
      ...(args.health ? { health: args.health } : {}),
      ...(milestone ? { milestone } : {}),
      actor: reporter,
      at: now,
    });
    await ctx.db.patch(thread._id, {
      statusNote: note,
      statusUpdatedAt: now,
      statusUpdatedBy: reporter,
      ...(args.health ? { health: args.health } : {}),
      updatedBy: reporter,
      updatedAt: now,
    });
    await logActivity(ctx, {
      entityType: "thread",
      entityId: thread._id,
      activityType: "thread.status_recorded",
      actor: reporter,
      at: now,
      summary: `Status for "${thread.title}"${milestone ? ` (${milestone})` : ""}: ${note}`,
      ...(args.health && args.health !== thread.health
        ? { diff: { health: { ...(thread.health ? { from: thread.health } : {}), to: args.health } } }
        : {}),
    });
    const reported = (await ctx.db.get(thread._id))!;
    await indexThread(ctx, reported);
    return { recorded: true, thread: presentThread(reported, settings, now) };
  },
});

export const createPhase = internalMutation({
  args: {
    actor,
    thread: v.string(),
    title: v.string(),
    description: v.optional(v.string()),
    status: v.optional(phaseStatus),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const thread = await threadBySlug(ctx, args.thread);
    const title = requireText(args.title, "title");
    const description = cleanText(args.description) ?? undefined;
    const last = await ctx.db
      .query("phases")
      .withIndex("by_thread", (q) => q.eq("threadId", thread._id))
      .order("desc")
      .first();
    const order = (last?.order ?? 0) + 1;
    const id = await ctx.db.insert("phases", {
      threadId: thread._id,
      order,
      title,
      ...(description ? { description } : {}),
      status: args.status ?? "planned",
      createdBy: args.actor,
      updatedBy: args.actor,
      updatedAt: now,
    });
    await logActivity(ctx, {
      entityType: "phase",
      entityId: id,
      activityType: "phase.created",
      actor: args.actor,
      at: now,
      summary: `Added phase ${order} "${title}" to "${thread.title}"`,
    });
    return { phase: { id, thread: thread.slug, order, title, description, status: args.status ?? "planned" } };
  },
});

export const updatePhase = internalMutation({
  args: {
    actor,
    id: v.string(),
    title: v.optional(v.string()),
    description: nullable(v.string()),
    status: v.optional(phaseStatus),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const phase = await phaseById(ctx, args.id);
    const thread = (await ctx.db.get(phase.threadId))!;
    const show = (doc: Doc<"phases">) => ({
      id: doc._id,
      thread: thread.slug,
      order: doc.order,
      title: doc.title,
      description: doc.description,
      status: doc.status,
    });
    const { patch, diff } = buildPatch(phase, {
      title: args.title === undefined ? undefined : requireText(args.title, "title"),
      description: cleanText(args.description),
      status: args.status,
    });
    // A repeated update changes nothing and logs nothing.
    if (Object.keys(patch).length === 0) return { changed: false, phase: show(phase) };
    await ctx.db.patch(phase._id, { ...patch, updatedBy: args.actor, updatedAt: now });
    const title = patch.title ?? phase.title;
    const onlyStatus = patch.status !== undefined && Object.keys(patch).length === 1;
    await logActivity(ctx, {
      entityType: "phase",
      entityId: phase._id,
      activityType: "phase.updated",
      actor: args.actor,
      at: now,
      summary: onlyStatus
        ? `Phase "${title}" of "${thread.title}" is now ${patch.status}`
        : `Updated phase "${title}" of "${thread.title}": ${Object.keys(diff).join(", ")}`,
      diff,
    });
    return { changed: true, phase: show((await ctx.db.get(phase._id))!) };
  },
});

/** A Thread's phases in plan order. Phases that share a number keep the order they were made in. */
async function phasesInOrder(ctx: QueryCtx, threadId: Id<"threads">): Promise<Doc<"phases">[]> {
  const phases = await ctx.db
    .query("phases")
    .withIndex("by_thread", (q) => q.eq("threadId", threadId))
    .collect();
  return phases.sort((a, b) => a.order - b.order || a._creationTime - b._creationTime);
}

async function phaseById(ctx: QueryCtx, given: string): Promise<Doc<"phases">> {
  const id = ctx.db.normalizeId("phases", given);
  const phase = id ? await ctx.db.get(id) : null;
  if (!phase) {
    throw refuse("not_found", `There is no phase with the id "${given}". Use get_thread to see a Thread's phases.`);
  }
  return phase;
}

/** Moves a phase one place earlier or later in its Thread's plan, and numbers the plan 1, 2, 3 again. */
export const movePhase = internalMutation({
  args: { actor, id: v.string(), direction: v.union(v.literal("up"), v.literal("down")) },
  handler: async (ctx, args) => {
    const now = Date.now();
    const phase = await phaseById(ctx, args.id);
    const thread = (await ctx.db.get(phase.threadId))!;
    const plan = await phasesInOrder(ctx, thread._id);
    const at = plan.findIndex((item) => item._id === phase._id);
    const to = at + (args.direction === "up" ? -1 : 1);
    // Already first or last: nothing to move, nothing to log.
    if (to < 0 || to >= plan.length) return { changed: false, order: phase.order };
    [plan[at], plan[to]] = [plan[to], plan[at]];
    for (const [index, item] of plan.entries()) {
      if (item.order === index + 1) continue;
      await ctx.db.patch(item._id, {
        order: index + 1,
        ...(item._id === phase._id ? { updatedBy: args.actor, updatedAt: now } : {}),
      });
    }
    await logActivity(ctx, {
      entityType: "phase",
      entityId: phase._id,
      activityType: "phase.moved",
      actor: args.actor,
      at: now,
      summary: `Moved phase "${phase.title}" of "${thread.title}" to place ${to + 1}`,
    });
    return { changed: true, order: to + 1 };
  },
});

/** Deletes a phase. Its tasks stay in the Thread, in no phase, and the rest of the plan closes up. */
export const removePhase = internalMutation({
  args: { actor, id: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const phase = await phaseById(ctx, args.id);
    const thread = (await ctx.db.get(phase.threadId))!;
    const tasks = (
      await ctx.db
        .query("tasks")
        .withIndex("by_thread", (q) => q.eq("threadId", thread._id))
        .collect()
    ).filter((task) => task.phaseId === phase._id);
    for (const task of tasks) await ctx.db.patch(task._id, { phaseId: undefined });
    await detach(ctx, phase._id);
    await ctx.db.delete(phase._id);
    for (const [index, item] of (await phasesInOrder(ctx, thread._id)).entries()) {
      if (item.order !== index + 1) await ctx.db.patch(item._id, { order: index + 1 });
    }
    // Logged on the Thread, which is still there to link to.
    await logActivity(ctx, {
      entityType: "thread",
      entityId: thread._id,
      activityType: "phase.removed",
      actor: args.actor,
      at: now,
      summary:
        `Removed phase "${phase.title}" from "${thread.title}"` +
        (tasks.length > 0 ? `; its ${tasks.length === 1 ? "task stays" : `${tasks.length} tasks stay`} in the Thread` : ""),
    });
    return { removed: true, tasksKept: tasks.length };
  },
});

/** One Thread in full: details, notes, phases, tasks, coming events and the latest status reports. */
export async function readThread(ctx: QueryCtx, args: { thread: string; now: number }) {
  const now = args.now;
  const settings = await getSettings(ctx);
  const areas = await areaNames(ctx);
  const thread = await threadBySlug(ctx, args.thread);
  const phases = await phasesInOrder(ctx, thread._id);
  const tasks = await ctx.db
    .query("tasks")
    .withIndex("by_thread", (q) => q.eq("threadId", thread._id))
    .collect();
  const updates = await ctx.db
    .query("threadUpdates")
    .withIndex("by_thread", (q) => q.eq("threadId", thread._id))
    .order("desc")
    .take(5);
  // Its events that are not over yet, soonest first. One that began a day ago may still be running.
  const events = (
    await ctx.db
      .query("calendarEvents")
      .withIndex("by_thread", (q) => q.eq("threadId", thread._id).gte("startAt", now - 31 * 86_400_000))
      .collect()
  ).filter((event) => event.status !== "cancelled" && eventOverAt(event, settings.timeZone) > now);
  const open = tasks.filter((task) => task.status !== "done" && task.status !== "cancelled");
  const closed = tasks
    .filter((task) => task.status === "done" || task.status === "cancelled")
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const components = await componentsOf(ctx, thread._id);
  return {
    thread: {
      ...presentThread(thread, settings, now),
      stage: planStage(thread, tasks, components, now),
      ...tally(components),
      description: thread.description,
      notesPad: thread.notesPad,
    },
    /** What it is made of, and the budget their costs add up to. */
    ...(await readComponents(ctx, thread, settings.timeZone)),
    phases: phases.map((phase) => ({
      id: phase._id,
      order: phase.order,
      title: phase.title,
      description: phase.description,
      status: phase.status,
    })),
    openTasks: open.map((task) => presentTask(task, thread.slug, settings.timeZone, areas)),
    /** Its events still to come or under way, from Skippy's calendar and copies of the owner's Google calendar. */
    events: events.map((event) => presentEvent(event, thread.slug, settings.timeZone)),
    recentlyClosedTasks: closed.slice(0, 10).map((task) => presentTask(task, thread.slug, settings.timeZone, areas)),
    closedTaskCount: closed.length,
    /** What files the Thread holds. They are opened from the dashboard; there is no tool that reads one. */
    files: (await filesOn(ctx, thread._id)).map(describeFile),
    recentUpdates: updates.map((update) => ({
      at: iso(update.at),
      by: actorLabel(update.actor),
      /** True when the nightly sweep wrote it from the Thread's commits, because no session had reported. */
      fromSweep: update.actor.kind === "agent" && update.actor.ref === SWEEP_REF,
      note: update.note,
      health: update.health,
      milestone: update.milestone,
    })),
  };
}

export const get = internalQuery({
  args: { thread: v.string() },
  handler: (ctx, args) => readThread(ctx, { thread: args.thread, now: Date.now() }),
});

const BOARD_ORDER = ["active", "idea", "paused", "completed", "archived"] as const;
const OPEN_STATUSES = ["in_progress", "todo", "waiting"] as const;

/** Every Thread, the live ones first, each with how much is open and what comes next. */
export async function threadBoard(ctx: QueryCtx, args: { now: number }) {
  const settings = await getSettings(ctx);
  const areas = await areaNames(ctx);
  const threads = await ctx.db.query("threads").collect();
  const open = new Map<Id<"threads">, Doc<"tasks">[]>();
  for (const status of OPEN_STATUSES) {
    const tasks = await ctx.db
      .query("tasks")
      .withIndex("by_status", (q) => q.eq("status", status))
      .collect();
    for (const task of tasks) {
      if (!task.threadId) continue;
      open.set(task.threadId, [...(open.get(task.threadId) ?? []), task]);
    }
  }
  // What to do next: work that can move first, then by deadline.
  const next = (a: Doc<"tasks">, b: Doc<"tasks">) =>
    Number(a.status === "waiting") - Number(b.status === "waiting") || (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity);
  return {
    threads: await Promise.all(threads
      .sort(
        (a, b) => BOARD_ORDER.indexOf(a.status) - BOARD_ORDER.indexOf(b.status) || a.title.localeCompare(b.title),
      )
      .map(async (thread) => {
        const tasks = (open.get(thread._id) ?? []).sort(next);
        // A dated Thread's stage needs its done tasks too. There are few, so they are read one by one.
        const all =
          finishOf(thread) === "date"
            ? await ctx.db
                .query("tasks")
                .withIndex("by_thread", (q) => q.eq("threadId", thread._id))
                .collect()
            : tasks;
        const components = await componentsOf(ctx, thread._id);
        return {
          ...presentThread(thread, settings, args.now),
          stage: planStage(thread, all, components, args.now),
          ...tally(components),
          openTaskCount: tasks.length,
          nextTasks: tasks.slice(0, 3).map((task) => presentTask(task, thread.slug, settings.timeZone, areas)),
        };
      })),
  };
}

/** Threads by title. With no status given, every Thread that is not archived. */
export async function listThreads(ctx: QueryCtx, args: { status?: Doc<"threads">["status"]; now: number }) {
  const settings = await getSettings(ctx);
  const status = args.status;
  const threads = status
    ? await ctx.db
        .query("threads")
        .withIndex("by_status", (q) => q.eq("status", status))
        .collect()
    : (await ctx.db.query("threads").collect()).filter((thread) => thread.status !== "archived");
  return {
    threads: threads
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((thread) => presentThread(thread, settings, args.now)),
  };
}

export const list = internalQuery({
  args: { status: v.optional(threadStatus) },
  handler: (ctx, args) => listThreads(ctx, { status: args.status, now: Date.now() }),
});
