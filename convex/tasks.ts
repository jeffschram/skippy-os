import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import { buildPatch, cleanText, getSettings, iso, logActivity, refuse, requireText, showWhen, when } from "./lib/common";
import { detach } from "./lib/remove";
import { indexTask } from "./lib/searchIndex";
import { remindArg, showRemind, storedRemind, taskTime } from "./reminders";
import { actor, commitment, taskStatus } from "./schema";
import { areaNames, resolveArea } from "./lib/areas";

/** Task operations. Internal: they run only through `gateway.call` or the web app's own functions. */

const nullable = <T extends Parameters<typeof v.optional>[0]>(validator: T) => v.optional(v.union(validator, v.null()));

export function presentTask(task: Doc<"tasks">, threadSlug: string | undefined, timeZone: string, areas?: Map<Id<"areas">, string>) {
  return {
    id: task._id,
    title: task.title,
    description: task.description,
    status: task.status,
    thread: threadSlug,
    /** The area of life it sits in, such as Household. */
    area: task.areaId ? areas?.get(task.areaId) : undefined,
    phaseId: task.phaseId,
    commitment: task.commitment ?? "must",
    due: showWhen(task.dueAt, timeZone),
    scheduledFor: showWhen(task.scheduledFor, timeZone),
    waitingOn: task.waitingOn,
    location: task.location,
    /** Minutes before its time of day that a reminder goes out, or null for none. Only a task with a time gets one. */
    remindMinutes: showRemind(task.remindMinutes),
    /** Whether it has a time of day, planned or due, and so can be reminded about. */
    hasTime: taskTime(task, timeZone) !== undefined,
    completedAt: iso(task.completedAt),
  };
}

export const upsert = internalMutation({
  args: {
    actor,
    id: v.optional(v.string()),
    title: v.optional(v.string()),
    description: nullable(v.string()),
    status: v.optional(taskStatus),
    thread: nullable(v.string()),
    /** An area by name. Null takes the task out of its area. */
    area: nullable(v.string()),
    phaseId: nullable(v.string()),
    commitment: nullable(commitment),
    dueAt: nullable(v.string()),
    scheduledFor: nullable(v.string()),
    waitingOn: nullable(v.string()),
    location: nullable(v.string()),
    /** Minutes before its time to remind the owner. Null for no reminder. */
    remindMinutes: remindArg,
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const settings = await getSettings(ctx);
    const areas = await areaNames(ctx);

    let existing: Doc<"tasks"> | null = null;
    if (args.id !== undefined) {
      const id = ctx.db.normalizeId("tasks", args.id);
      existing = id ? await ctx.db.get(id) : null;
      if (!existing) throw refuse("not_found", `There is no task with the id "${args.id}".`);
    }

    // Which Thread the task ends up in: the one named, or the one it is already in.
    let threadId: Id<"threads"> | null | undefined;
    if (args.thread === null) threadId = null;
    else if (args.thread !== undefined) {
      const slug = args.thread.trim().toLowerCase();
      const thread = await ctx.db
        .query("threads")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique();
      if (!thread) throw refuse("not_found", `There is no Thread with the slug "${args.thread}".`);
      threadId = thread._id;
    }
    const finalThreadId = threadId === undefined ? existing?.threadId : (threadId ?? undefined);

    let phaseId: Id<"phases"> | null | undefined;
    if (args.phaseId === null) phaseId = null;
    else if (args.phaseId !== undefined) {
      const id = ctx.db.normalizeId("phases", args.phaseId);
      const phase = id ? await ctx.db.get(id) : null;
      if (!phase) throw refuse("not_found", `There is no phase with the id "${args.phaseId}".`);
      if (phase.threadId !== finalThreadId) {
        throw refuse("invalid_arguments", "That phase belongs to a different Thread than the task.");
      }
      phaseId = phase._id;
    } else if (existing?.phaseId && threadId !== undefined && threadId !== existing.threadId) {
      // Moving a task to another Thread takes it out of the old Thread's phase.
      phaseId = null;
    }

    const status = args.status;
    const fields = {
      title: args.title === undefined ? undefined : requireText(args.title, "title"),
      description: cleanText(args.description),
      status,
      threadId,
      areaId: await resolveArea(ctx, args.area),
      phaseId,
      commitment: args.commitment,
      dueAt: when(args.dueAt, settings.timeZone, "end", "dueAt"),
      scheduledFor: when(args.scheduledFor, settings.timeZone, "start", "scheduledFor"),
      waitingOn: cleanText(args.waitingOn),
      location: cleanText(args.location),
      remindMinutes: storedRemind(args.remindMinutes),
      // Finishing a task stamps it; reopening it clears the stamp.
      completedAt:
        status === undefined
          ? undefined
          : status === "done"
            ? (existing?.status === "done" ? existing.completedAt : now)
            : null,
    };

    if (existing) {
      const { patch, diff } = buildPatch(existing, fields);
      const slug = finalThreadId ? (await ctx.db.get(finalThreadId))?.slug : undefined;
      if (Object.keys(patch).length === 0) {
        return { created: false, changed: false, task: presentTask(existing, slug, settings.timeZone, areas) };
      }
      await ctx.db.patch(existing._id, { ...patch, updatedBy: args.actor, updatedAt: now });
      const title = patch.title ?? existing.title;
      const finished = patch.status === "done";
      delete diff.completedAt;
      await logActivity(ctx, {
        entityType: "task",
        entityId: existing._id,
        activityType: finished ? "task.completed" : "task.updated",
        actor: args.actor,
        at: now,
        summary: finished ? `Completed task "${title}"` : `Updated task "${title}": ${Object.keys(diff).join(", ")}`,
        diff,
      });
      const updated = (await ctx.db.get(existing._id))!;
      await indexTask(ctx, updated);
      return { created: false, changed: true, task: presentTask(updated, slug, settings.timeZone, areas) };
    }

    const title = requireText(args.title, "title");
    const newStatus = status ?? "todo";
    const id = await ctx.db.insert("tasks", {
      title,
      status: newStatus,
      ...(fields.description ? { description: fields.description } : {}),
      ...(finalThreadId ? { threadId: finalThreadId } : {}),
      ...(fields.areaId ? { areaId: fields.areaId } : {}),
      ...(phaseId ? { phaseId } : {}),
      ...(fields.commitment ? { commitment: fields.commitment } : {}),
      ...(typeof fields.dueAt === "number" ? { dueAt: fields.dueAt } : {}),
      ...(typeof fields.scheduledFor === "number" ? { scheduledFor: fields.scheduledFor } : {}),
      ...(fields.waitingOn ? { waitingOn: fields.waitingOn } : {}),
      ...(fields.location ? { location: fields.location } : {}),
      ...(fields.remindMinutes !== undefined ? { remindMinutes: fields.remindMinutes } : {}),
      ...(newStatus === "done" ? { completedAt: now } : {}),
      createdBy: args.actor,
      updatedBy: args.actor,
      updatedAt: now,
    });
    const thread = finalThreadId ? await ctx.db.get(finalThreadId) : null;
    await logActivity(ctx, {
      entityType: "task",
      entityId: id,
      activityType: "task.created",
      actor: args.actor,
      at: now,
      summary: `Created task "${title}"${thread ? ` in "${thread.title}"` : ""}`,
    });
    const created = (await ctx.db.get(id))!;
    await indexTask(ctx, created);
    return { created: true, changed: true, task: presentTask(created, thread?.slug, settings.timeZone, areas) };
  },
});

export const complete = internalMutation({
  args: { actor, id: v.string(), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const now = Date.now();
    const settings = await getSettings(ctx);
    const areas = await areaNames(ctx);
    const id = ctx.db.normalizeId("tasks", args.id);
    const task = id ? await ctx.db.get(id) : null;
    if (!task) throw refuse("not_found", `There is no task with the id "${args.id}".`);
    const slug = task.threadId ? (await ctx.db.get(task.threadId))?.slug : undefined;
    // Completing a finished task again changes nothing and logs nothing.
    if (task.status === "done") {
      return { changed: false, task: presentTask(task, slug, settings.timeZone, areas) };
    }
    const note = cleanText(args.note);
    await ctx.db.patch(task._id, { status: "done", completedAt: now, updatedBy: args.actor, updatedAt: now });
    await logActivity(ctx, {
      entityType: "task",
      entityId: task._id,
      activityType: "task.completed",
      actor: args.actor,
      at: now,
      summary: `Completed task "${task.title}"${note ? `: ${note}` : ""}`,
      diff: { status: { from: task.status, to: "done" } },
    });
    return { changed: true, task: presentTask((await ctx.db.get(task._id))!, slug, settings.timeZone, areas) };
  },
});

/**
 * Deletes a task for good, with its search entry and its links. Its lines in
 * the activity log stay. Only the owner's dashboard runs this: no agent tool does.
 */
export const remove = internalMutation({
  args: { actor, id: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = ctx.db.normalizeId("tasks", args.id);
    const task = id ? await ctx.db.get(id) : null;
    if (!task) throw refuse("not_found", `There is no task with the id "${args.id}".`);
    const thread = task.threadId ? await ctx.db.get(task.threadId) : null;
    await detach(ctx, task._id);
    await ctx.db.delete(task._id);
    await logActivity(ctx, {
      entityType: "task",
      entityId: task._id,
      activityType: "task.deleted",
      actor: args.actor,
      at: now,
      summary: `Deleted task "${task.title}"${thread ? ` from "${thread.title}"` : ""}`,
    });
    return { deleted: true };
  },
});
