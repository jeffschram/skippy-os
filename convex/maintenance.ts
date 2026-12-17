import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import {
  indexCompany,
  indexEvent,
  indexKnowledge,
  indexPerson,
  indexThread,
  indexRecurrence,
  indexTask,
} from "./lib/searchIndex";

/**
 * Rebuilds the search rows for every record. Run it by hand after a change to
 * what search covers: `npx convex run maintenance:reindexSearch`.
 * It reads every record in one go, which is fine at one person's scale.
 */
export const reindexSearch = internalMutation({
  args: {},
  handler: async (ctx) => {
    const counts = { thread: 0, task: 0, person: 0, company: 0, knowledge: 0, event: 0, recurrence: 0 };
    for (const doc of await ctx.db.query("threads").collect()) {
      await indexThread(ctx, doc);
      counts.thread++;
    }
    for (const doc of await ctx.db.query("tasks").collect()) {
      await indexTask(ctx, doc);
      counts.task++;
    }
    for (const doc of await ctx.db.query("people").collect()) {
      await indexPerson(ctx, doc);
      counts.person++;
    }
    for (const doc of await ctx.db.query("companies").collect()) {
      await indexCompany(ctx, doc);
      counts.company++;
    }
    for (const doc of await ctx.db.query("knowledge").collect()) {
      await indexKnowledge(ctx, doc);
      counts.knowledge++;
    }
    for (const doc of await ctx.db.query("calendarEvents").collect()) {
      await indexEvent(ctx, doc);
      counts.event++;
    }
    for (const doc of await ctx.db.query("recurrences").collect()) {
      await indexRecurrence(ctx, doc);
      counts.recurrence++;
    }
    return counts;
  },
});

/**
 * The rename of 2026-12-17: a project became a Thread, in the database too.
 * Convex cannot rename a table, so every `projects` row is copied to `threads`
 * under a new id, and everything that pointed at the old id is repointed:
 * `projectId` fields become `threadId`, and stored references of type
 * "project" become "thread". Old and new rows are matched by slug, which
 * never changes.
 *
 * It works a page at a time and schedules itself until it is done, so it can
 * be run on any amount of data, and run again safely: a row already renamed is
 * left alone. The deploy starts it; by hand it is
 * `npx convex run maintenance:renameProjectsToThreads`.
 * `maintenance:renameProgress` says what is left.
 */
const CHILD_TABLES = ["components", "decisions", "decisionOptions", "budgetLines", "phases", "tasks", "calendarEvents"] as const;
const REF_TABLES = [
  "relationships",
  "entitySourceRefs",
  "searchDocs",
  "activityEvents",
  "chats",
  "chatMessages",
  "ingestionReceipts",
  "files",
  "captures",
  "flags",
] as const;
const RENAME_STAGES = ["threads", "projectUpdates", ...CHILD_TABLES, ...REF_TABLES, "cleanup"] as const;
const RENAME_PAGE = 200;

// The rows being renamed do not fit the schema's types, by definition.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Loose = Record<string, any>;

/** Old project id to new thread id, matched by slug. */
async function threadIdsByProjectId(ctx: MutationCtx): Promise<Map<string, Id<"threads">>> {
  const bySlug = new Map((await ctx.db.query("threads").collect()).map((thread) => [thread.slug, thread._id]));
  const map = new Map<string, Id<"threads">>();
  for (const project of (await ctx.db.query("projects").collect()) as Loose[]) {
    const threadId = bySlug.get(project.slug);
    if (threadId) map.set(project._id, threadId);
  }
  return map;
}

/** A stored reference to a project, repointed at its thread. Anything else comes back unchanged. */
function renamedRef(ref: Loose | undefined, map: Map<string, Id<"threads">>): Loose | undefined {
  if (!ref || ref.entityType !== "project") return ref;
  return { entityType: "thread", entityId: map.get(ref.entityId) ?? ref.entityId };
}

/** The fields of one row that must change, or null when none do. */
function renamedFields(table: (typeof REF_TABLES)[number], row: Loose, map: Map<string, Id<"threads">>): Loose | null {
  const patch: Loose = {};
  const ref = (field: string) => {
    if (row[field]?.entityType === "project") patch[field] = renamedRef(row[field], map);
  };
  switch (table) {
    case "relationships":
      ref("from");
      ref("to");
      break;
    case "entitySourceRefs":
    case "ingestionReceipts":
      ref("entityRef");
      break;
    case "searchDocs":
      if (row.entityType === "project") Object.assign(patch, { entityType: "thread", entityId: map.get(row.entityId) ?? row.entityId });
      break;
    case "activityEvents":
      ref("entityRef");
      if (typeof row.activityType === "string" && row.activityType.startsWith("project.")) {
        patch.activityType = `thread.${row.activityType.slice("project.".length)}`;
      }
      break;
    case "chats":
      ref("promotedTo");
      if (row.scope?.entityRef?.entityType === "project") patch.scope = { ...row.scope, entityRef: renamedRef(row.scope.entityRef, map) };
      break;
    case "chatMessages": {
      const stale = (card: Loose) => card.kind === "project" || card.draft?.project !== undefined || card.resultRef?.entityType === "project";
      if (Array.isArray(row.cards) && row.cards.some(stale)) {
        patch.cards = row.cards.map((card: Loose) => {
          const { project, ...draft } = card.draft ?? {};
          return {
            ...card,
            kind: card.kind === "project" ? "thread" : card.kind,
            draft: project === undefined ? draft : { ...draft, thread: project },
            ...(card.resultRef ? { resultRef: renamedRef(card.resultRef, map) } : {}),
          };
        });
      }
      break;
    }
    case "files":
      ref("attachedTo");
      break;
    case "captures":
      ref("about");
      if (Array.isArray(row.resultRefs) && row.resultRefs.some((entry: Loose) => entry.entityType === "project")) {
        patch.resultRefs = row.resultRefs.map((entry: Loose) => renamedRef(entry, map));
      }
      break;
    case "flags":
      ref("about");
      break;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

export const renameProjectsToThreads = internalMutation({
  args: { stage: v.optional(v.number()), cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args): Promise<string> => {
    const index = args.stage ?? 0;
    const stage = RENAME_STAGES[index];
    if (!stage) return "The rename is finished.";
    const next = (cursor: string | null, toNextStage: boolean) =>
      ctx.scheduler.runAfter(0, internal.maintenance.renameProjectsToThreads, toNextStage ? { stage: index + 1 } : { stage: index, cursor });

    if (stage === "threads") {
      const existing = new Set((await ctx.db.query("threads").collect()).map((thread) => thread.slug));
      let made = 0;
      for (const project of (await ctx.db.query("projects").collect()) as Loose[]) {
        if (existing.has(project.slug)) continue;
        const { _id, _creationTime, ...fields } = project;
        void _id;
        // The copy is a new row, so the day the project was made is carried over.
        await ctx.db.insert("threads", { ...fields, createdAt: fields.createdAt ?? _creationTime } as any);
        made++;
      }
      await next(null, true);
      return `Copied ${made} projects to threads.`;
    }

    if (stage === "cleanup") {
      const left = await ctx.db.query("projects").take(RENAME_PAGE);
      for (const project of left) await ctx.db.delete(project._id);
      if (left.length === RENAME_PAGE) await next(null, false);
      return left.length === RENAME_PAGE ? "Removing the old project rows." : "The rename is finished.";
    }

    const map = await threadIdsByProjectId(ctx);
    const page = await (ctx.db.query(stage) as any).paginate({ cursor: args.cursor ?? null, numItems: RENAME_PAGE });
    let changed = 0;
    for (const row of page.page as Loose[]) {
      if (stage === "projectUpdates") {
        const threadId = map.get(row.projectId);
        if (!threadId) continue;
        const { _id, _creationTime, projectId, ...fields } = row;
        void _creationTime;
        void projectId;
        await ctx.db.insert("threadUpdates", { ...fields, threadId } as any);
        await ctx.db.delete(_id);
        changed++;
      } else if ((CHILD_TABLES as readonly string[]).includes(stage)) {
        if (row.projectId === undefined) continue;
        const threadId = map.get(row.projectId);
        // A row whose project is gone is left as it is, to be looked at by hand.
        if (!threadId) continue;
        await ctx.db.patch(row._id, { threadId, projectId: undefined } as any);
        changed++;
      } else {
        const patch = renamedFields(stage as (typeof REF_TABLES)[number], row, map);
        if (!patch) continue;
        await ctx.db.patch(row._id, patch as any);
        changed++;
      }
    }
    await next(page.continueCursor, page.isDone);
    return `${stage}: renamed ${changed} of ${page.page.length} rows${page.isDone ? "" : ", more to go"}.`;
  },
});

/** What the rename has left to do. All zeros means it is finished and the schema can be checked again. */
export const renameProgress = internalQuery({
  args: {},
  handler: async (ctx) => {
    const left: Record<string, number> = {
      projects: (await ctx.db.query("projects").collect()).length,
      projectUpdates: (await ctx.db.query("projectUpdates").collect()).length,
    };
    for (const table of CHILD_TABLES) {
      left[table] = ((await ctx.db.query(table).collect()) as Loose[]).filter((row) => row.projectId !== undefined).length;
    }
    for (const table of ["relationships", "searchDocs", "chats", "files", "captures", "flags"] as const) {
      left[table] = ((await ctx.db.query(table).collect()) as Loose[]).filter((row) => renamedFields(table, row, new Map()) !== null).length;
    }
    return { threads: (await ctx.db.query("threads").collect()).length, left };
  },
});
/* eslint-enable @typescript-eslint/no-explicit-any */
