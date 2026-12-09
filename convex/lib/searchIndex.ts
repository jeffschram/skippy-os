import type { SearchableType } from "@skippy/shared";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { knowledgeTitle } from "./entities";
import { linkPeopleNamed } from "./mentions";

/**
 * Keeps `searchDocs` in step with the records it describes. Every write to a
 * searchable record ends by calling the matching function here. It also links
 * the record to the people its words name (see mentions.ts).
 */

const MAX_TEXT = 20_000;

async function index(
  ctx: MutationCtx,
  entityType: SearchableType,
  entityId: string,
  title: string,
  parts: (string | undefined)[],
): Promise<void> {
  const text = [title, ...parts]
    .filter((part): part is string => Boolean(part))
    .join("\n")
    .slice(0, MAX_TEXT);
  const existing = await ctx.db
    .query("searchDocs")
    .withIndex("by_entity", (q) => q.eq("entityId", entityId))
    .unique();
  if (!existing) await ctx.db.insert("searchDocs", { entityType, entityId, title, text });
  else if (existing.title !== title || existing.text !== text) await ctx.db.patch(existing._id, { title, text });
  else return;
  await linkPeopleNamed(ctx, { entityType, entityId }, text);
}

/** A project is found by its own words and by those of its components. */
export async function indexProject(ctx: MutationCtx, doc: Doc<"projects">) {
  const components = await ctx.db
    .query("components")
    .withIndex("by_project", (q) => q.eq("projectId", doc._id))
    .collect();
  const theirs = components.filter((component) => component.state !== "dropped").flatMap((component) => [component.title, component.body]);
  await index(ctx, "project", doc._id, doc.title, [doc.summary, doc.request, doc.description, doc.statusNote, doc.notesPad, doc.slug, ...theirs]);
}

export const indexTask = (ctx: MutationCtx, doc: Doc<"tasks">) =>
  index(ctx, "task", doc._id, doc.title, [doc.description, doc.waitingOn, doc.location]);

export const indexPerson = (ctx: MutationCtx, doc: Doc<"people">) =>
  index(ctx, "person", doc._id, doc.name, [
    ...(doc.aliases ?? []),
    ...doc.emails,
    ...doc.phoneNumbers,
    doc.roleTitle,
    doc.relationshipContext,
    doc.notes,
  ]);

export const indexCompany = (ctx: MutationCtx, doc: Doc<"companies">) =>
  index(ctx, "company", doc._id, doc.name, [doc.domain, doc.website, doc.notes]);

export const indexEvent = (ctx: MutationCtx, doc: Doc<"calendarEvents">) =>
  index(ctx, "event", doc._id, doc.title, [doc.description, doc.location]);

export const indexRecurrence = (ctx: MutationCtx, doc: Doc<"recurrences">) =>
  index(ctx, "recurrence", doc._id, doc.title, [doc.description]);

export const indexKnowledge = (ctx: MutationCtx, doc: Doc<"knowledge">) =>
  index(ctx, "knowledge", doc._id, knowledgeTitle(doc), [
    doc.summary,
    doc.body,
    doc.url,
    doc.whyItMatters,
    doc.decision?.chosen,
    doc.decision?.rationale,
    ...(doc.decision?.options ?? []),
  ]);
