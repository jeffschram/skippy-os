import { actorLabel, HOLDER_KINDS, localDate, STILL_KINDS, type ComponentKind, type ComponentState } from "@skippy/shared";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalMutation, type MutationCtx, type QueryCtx } from "./_generated/server";
import { showMoment } from "./agenda";
import { buildPatch, cleanText, getSettings, iso, logActivity, refuse, requireText, when } from "./lib/common";
import { indexProject } from "./lib/searchIndex";
import { actor, componentKind, componentState } from "./schema";

/**
 * What a Thread is made of. A Thread is a project seen as a request and
 * whatever has gathered under it; its components are the nouns in it: a
 * purchase, an event, a decision, a question, a message, a note, or a group
 * holding others. Skills are the verbs that move a component along.
 *
 * Every component has the same life: request, exploring (candidates turn up
 * inside it), proposed (a shortlist or draft waits on the owner), committed
 * (chosen, booked or approved), done. It can step back, and it can be
 * dropped. A question for the owner sits on the component as its `ask`, so it
 * shows on Home and does not scroll away with a chat.
 *
 * Other views read a component's time, place and cost without knowing its
 * kind: a set Event keeps a calendar event, so Today and the Agenda show it,
 * and the Thread's budget is the sum of what its components cost.
 *
 * Changes are logged against the project, and the last few moves are kept on
 * the component itself, so it can say how it got where it is.
 */

type Component = Doc<"components">;
type By = Component["updatedBy"];
const nullable = <T extends Parameters<typeof v.optional>[0]>(validator: T) => v.optional(v.union(validator, v.null()));

const MAX_BODY = 20_000;
const MAX_DETAILS = 4000;
const MAX_CANDIDATES = 12;
const MAX_CHOICES = 6;
const KEEP_HISTORY = 20;

/** The states in which a component is still being worked on. */
const LIVE: readonly ComponentState[] = ["request", "exploring", "proposed", "committed"];
/** The kinds that are settled by choosing, with nothing left to do after. */
const SETTLED_BY_CHOICE: readonly ComponentKind[] = ["decision", "question", "place"];
/** The kinds that hold what they hold and have no life to speak of. */
const STILL = STILL_KINDS;

/** An amount of money: not negative, kept to the cent. */
export function money(value: number, field: string): number {
  if (!Number.isFinite(value) || value < 0) throw refuse("invalid_arguments", `${field} must be an amount of zero or more.`);
  return Math.round(value * 100) / 100;
}
const amount = (value: number | null | undefined, field: string) => (value === undefined || value === null ? value : money(value, field));

function limited(value: string | null | undefined, field: string, max: number) {
  const text = cleanText(value);
  if (text && text.length > max) throw refuse("invalid_arguments", `${field} is limited to ${max} characters.`);
  return text;
}

function webAddress(value: string | null | undefined) {
  const text = limited(value, "url", 2000);
  if (text && !/^https?:\/\//i.test(text)) throw refuse("invalid_arguments", "url must start with http:// or https://.");
  return text;
}

async function projectNamed(ctx: QueryCtx, slug: string): Promise<Doc<"projects">> {
  const project = await ctx.db
    .query("projects")
    .withIndex("by_slug", (q) => q.eq("slug", slug.trim().toLowerCase()))
    .unique();
  if (!project) throw refuse("not_found", `There is no project with the slug "${slug}". Use list_projects to see them.`);
  return project;
}

export async function componentById(ctx: QueryCtx, given: string): Promise<Component> {
  const id = ctx.db.normalizeId("components", given);
  const found = id ? await ctx.db.get(id) : null;
  if (!found) throw refuse("not_found", `There is no component with the id "${given}". Use get_project to see a project's components.`);
  return found;
}

export async function componentsOf(ctx: QueryCtx, projectId: Id<"projects">): Promise<Component[]> {
  return await ctx.db
    .query("components")
    .withIndex("by_project", (q) => q.eq("projectId", projectId))
    .collect();
}

/** Whether a component is waiting on the owner: it asks something, or it has a shortlist or draft ready. */
export const waitsOnOwner = (component: Pick<Component, "ask" | "state">) => component.ask !== undefined || component.state === "proposed";

/** What a component costs: what was spent once it is, otherwise what is planned, otherwise the chosen candidate's price. */
function plannedCost(component: Component): number | undefined {
  if (component.planned !== undefined) return component.planned;
  return component.candidates?.find((candidate) => candidate.id === component.chosenId)?.price;
}

export function presentComponent(component: Component, timeZone: string) {
  return {
    id: component._id,
    parent: component.parentId,
    kind: component.kind,
    title: component.title,
    request: component.request,
    state: component.state,
    body: component.body,
    candidates: (component.candidates ?? []).map((candidate) => ({ ...candidate, chosen: candidate.id === component.chosenId })),
    chosenId: component.chosenId,
    why: component.why,
    ask: component.ask ? { question: component.ask.question, choices: component.ask.choices ?? [], askedAt: iso(component.ask.askedAt)! } : undefined,
    /** True while the next move is the owner's: it asks something, or a shortlist or draft is ready. */
    waiting: waitsOnOwner(component) && component.state !== "dropped",
    start: showMoment(component.startAt, timeZone),
    end: showMoment(component.endAt, timeZone),
    allDay: component.allDay ?? false,
    location: component.location,
    planned: plannedCost(component),
    spent: component.spent,
    url: component.url,
    /** The calendar event it keeps while it is set, which is what Today and the Agenda show. */
    eventId: component.eventId,
    history: (component.history ?? []).map((entry) => ({ at: iso(entry.at)!, by: actorLabel(entry.by), text: entry.text })),
    updatedAt: iso(component.updatedAt)!,
  };
}

const cents = (value: number) => Math.round(value * 100) / 100;

/** A project's components in order, and the budget their costs add up to. */
export async function readComponents(ctx: QueryCtx, project: Doc<"projects">, timeZone: string) {
  const all = (await componentsOf(ctx, project._id)).sort((a, b) => a.order - b.order || a._creationTime - b._creationTime);
  const counted = all.filter((component) => component.state !== "dropped");
  return {
    /** What the Thread is made of. A component with `parent` sits under that group. */
    components: all.map((component) => presentComponent(component, timeZone)),
    /** What its components cost: `total` is the amount to stay within, when one is set. */
    budget: {
      total: project.budget,
      planned: cents(counted.reduce((sum, component) => sum + (plannedCost(component) ?? 0), 0)),
      spent: cents(counted.reduce((sum, component) => sum + (component.spent ?? 0), 0)),
    },
  };
}

/** How a project's components stand, for a row in a list: how many are live, and how many wait on the owner. */
export function tally(components: Component[]) {
  const live = components.filter((component) => LIVE.includes(component.state) && !STILL.includes(component.kind));
  return {
    components: components.filter((component) => component.state !== "dropped").length,
    live: live.length,
    waiting: components.filter((component) => waitsOnOwner(component) && component.state !== "dropped").length,
  };
}

/** Every component waiting on the owner, across the active projects, oldest question first. */
export async function waitingOnOwner(ctx: QueryCtx) {
  const found: Component[] = [];
  for (const state of LIVE) {
    const rows = await ctx.db
      .query("components")
      .withIndex("by_state", (q) => q.eq("state", state))
      .collect();
    found.push(...rows.filter(waitsOnOwner));
  }
  const waiting = [];
  for (const component of found) {
    const project = await ctx.db.get(component.projectId);
    if (!project || project.status === "archived" || project.status === "completed") continue;
    waiting.push({
      id: component._id,
      slug: project.slug,
      project: project.title,
      kind: component.kind,
      title: component.title,
      question: component.ask?.question,
      choices: component.ask?.choices ?? [],
      /** With no question, what is ready to look at: a shortlist, or a draft. */
      ready: component.ask ? undefined : (component.candidates?.length ?? 0) > 0 ? ("options" as const) : ("draft" as const),
      since: iso(component.ask?.askedAt ?? component.updatedAt)!,
    });
  }
  return waiting.sort((a, b) => a.since.localeCompare(b.since));
}

const log = (ctx: MutationCtx, project: Doc<"projects">, by: By, at: number, activityType: string, summary: string) =>
  logActivity(ctx, { entityType: "project", entityId: project._id, activityType, actor: by, at, summary });

const withHistory = (component: Pick<Component, "history">, at: number, by: By, lines: string[]) =>
  lines.length === 0 ? {} : { history: [...(component.history ?? []), ...lines.map((text) => ({ at, by, text }))].slice(-KEEP_HISTORY) };

/**
 * Keeps a set Event's calendar event in step: there while the component has a
 * time and is committed or done, called off when it steps back or is dropped.
 */
async function syncEvent(ctx: MutationCtx, component: Component, project: Doc<"projects">, by: By): Promise<void> {
  if (component.kind !== "event") return;
  const { timeZone } = await getSettings(ctx);
  const set = component.startAt !== undefined && (component.state === "committed" || component.state === "done");
  const existing = component.eventId ? await ctx.db.get(component.eventId) : null;
  if (!set) {
    if (existing && existing.status !== "cancelled") {
      await ctx.runMutation(internal.agenda.upsertEvent, { actor: by, id: existing._id, status: "cancelled" });
    }
    return;
  }
  const allDay = component.allDay ?? false;
  const say = (at: number) => (allDay ? localDate(at, timeZone) : new Date(at).toISOString());
  const result = await ctx.runMutation(internal.agenda.upsertEvent, {
    actor: by,
    ...(existing ? { id: existing._id } : {}),
    title: component.title,
    startAt: say(component.startAt!),
    endAt: component.endAt === undefined ? null : say(component.endAt),
    allDay,
    location: component.location ?? null,
    status: "confirmed",
    project: project.slug,
  });
  const eventId = (result as { event: { id: Id<"calendarEvents"> } }).event.id;
  if (eventId !== component.eventId) await ctx.db.patch(component._id, { eventId });
}

/** A made decision is saved to Memory, linked to the project; one opened again is archived there. */
async function syncDecision(ctx: MutationCtx, before: Component | undefined, component: Component, project: Doc<"projects">, by: By) {
  if (component.kind !== "decision") return;
  const chosen = component.candidates?.find((candidate) => candidate.id === component.chosenId);
  if (component.state === "done" && chosen) {
    const saved = await ctx.runMutation(internal.knowledge.upsert, {
      actor: by,
      ...(component.knowledgeId ? { id: component.knowledgeId } : { kind: "decision" as const }),
      title: `${component.title} ${chosen.title}`.slice(0, 200),
      body: component.why ?? null,
      lifecycle: "active",
      decision: {
        options: (component.candidates ?? []).map((candidate) => candidate.title),
        chosen: chosen.title,
        ...(component.why ? { rationale: component.why } : {}),
      },
      about: [{ type: "project", id: project.slug }],
    });
    const knowledgeId = (saved as { knowledge?: { id?: string } }).knowledge?.id;
    const key = knowledgeId ? ctx.db.normalizeId("knowledge", knowledgeId) : null;
    if (key && key !== component.knowledgeId) await ctx.db.patch(component._id, { knowledgeId: key });
  } else if (before?.state === "done" && component.knowledgeId) {
    await ctx.runMutation(internal.knowledge.upsert, { actor: by, id: component.knowledgeId, lifecycle: "archived" });
  }
}

const ask = v.object({ question: v.string(), choices: v.optional(v.array(v.string())) });

/**
 * Adds a component to a project, or changes one. Choosing a candidate settles
 * a decision or a question and commits anything else; taking the choice back
 * puts it before the owner again. `note` says why, and is kept in its history.
 */
export const upsert = internalMutation({
  args: {
    actor,
    id: v.optional(v.string()),
    project: v.optional(v.string()),
    parent: nullable(v.string()),
    kind: v.optional(componentKind),
    title: v.optional(v.string()),
    request: nullable(v.string()),
    state: v.optional(componentState),
    body: nullable(v.string()),
    startAt: nullable(v.string()),
    endAt: nullable(v.string()),
    allDay: v.optional(v.boolean()),
    location: nullable(v.string()),
    planned: nullable(v.number()),
    spent: nullable(v.number()),
    url: nullable(v.string()),
    ask: nullable(ask),
    chosen: nullable(v.string()),
    why: nullable(v.string()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const settings = await getSettings(ctx);
    const existing = args.id === undefined ? undefined : await componentById(ctx, args.id);
    if (!existing && args.project === undefined) throw refuse("invalid_arguments", "A new component needs a project.");
    const project = existing ? (await ctx.db.get(existing.projectId))! : await projectNamed(ctx, args.project!);
    const kind = existing?.kind ?? args.kind;
    if (!kind) throw refuse("invalid_arguments", "A new component needs a kind.");
    if (existing && args.kind !== undefined && args.kind !== existing.kind) {
      throw refuse("invalid_arguments", "A component keeps its kind. Drop it and add one of the other kind.");
    }

    let parentId: Id<"components"> | null | undefined;
    if (args.parent === null) parentId = null;
    else if (args.parent !== undefined) {
      const parent = await componentById(ctx, args.parent);
      if (parent.projectId !== project._id) throw refuse("invalid_arguments", "That group belongs to another project.");
      if (!HOLDER_KINDS.includes(parent.kind)) {
        throw refuse("invalid_arguments", "Only a group, a parts list, a roster, a board or a routine holds other components.");
      }
      if (existing && parent._id === existing._id) throw refuse("invalid_arguments", "A component cannot sit under itself.");
      if (HOLDER_KINDS.includes(kind)) throw refuse("invalid_arguments", "A component that holds others does not sit under another one.");
      parentId = parent._id;
    }

    // A time given as a bare day makes it a whole day unless the caller says otherwise.
    const allDay = args.allDay ?? (typeof args.startAt === "string" ? /^\d{4}-\d{2}-\d{2}$/.test(args.startAt.trim()) : undefined);
    const wholeDays = allDay ?? existing?.allDay ?? false;
    const startAt = when(args.startAt, settings.timeZone, "start", "startAt");
    const endAt = when(args.endAt, settings.timeZone, wholeDays ? "end" : "start", "endAt");
    const finalStart = startAt === undefined ? existing?.startAt : startAt;
    const finalEnd = endAt === undefined ? existing?.endAt : endAt;
    if (typeof finalStart === "number" && typeof finalEnd === "number" && finalEnd < finalStart) {
      throw refuse("invalid_arguments", "endAt is before startAt.");
    }

    let question: Component["ask"] | null | undefined;
    if (args.ask === null) question = null;
    else if (args.ask !== undefined) {
      const choices = (args.ask.choices ?? []).map((choice) => choice.trim()).filter(Boolean);
      if (choices.length > MAX_CHOICES) throw refuse("invalid_arguments", `A question offers up to ${MAX_CHOICES} choices.`);
      const text = requireText(args.ask.question, "ask.question");
      if (text.length > 500) throw refuse("invalid_arguments", "ask.question is limited to 500 characters.");
      // Asking the same thing again keeps the time it was first asked.
      const same = existing?.ask?.question === text && JSON.stringify(existing.ask.choices ?? []) === JSON.stringify(choices);
      question = same ? existing!.ask : { question: text, ...(choices.length > 0 ? { choices } : {}), askedAt: now };
    }

    // Choosing settles a decision or a question and commits anything else; taking the choice back reopens it.
    const candidates = existing?.candidates ?? [];
    let chosenId: string | null | undefined;
    let state = args.state;
    if (args.chosen === null) {
      chosenId = null;
      if (state === undefined && existing && (existing.state === "committed" || existing.state === "done")) state = "proposed";
    } else if (args.chosen !== undefined) {
      if (!candidates.some((candidate) => candidate.id === args.chosen)) {
        throw refuse("invalid_arguments", "That is not one of its candidates. Add it with upsert_candidate first.");
      }
      chosenId = args.chosen;
      if (state === undefined && existing?.state !== "done") state = SETTLED_BY_CHOICE.includes(kind) ? "done" : "committed";
    }
    if (kind === "decision" && (state ?? existing?.state) === "done" && !(chosenId ?? (chosenId === null ? undefined : existing?.chosenId))) {
      throw refuse("invalid_arguments", "Choose one of its candidates to decide it: pass chosen with the candidate's id.");
    }

    const fields = {
      title: args.title === undefined ? undefined : requireText(args.title, "title"),
      parentId,
      request: limited(args.request, "request", 2000),
      state,
      body: limited(args.body, "body", MAX_BODY),
      startAt,
      endAt,
      allDay,
      location: limited(args.location, "location", 500),
      planned: amount(args.planned, "planned"),
      spent: amount(args.spent, "spent"),
      url: webAddress(args.url),
      ask: question,
      chosenId,
      why: limited(args.why, "why", MAX_DETAILS),
    };
    const note = cleanText(args.note) ?? undefined;
    if (note && note.length > 500) throw refuse("invalid_arguments", "note is limited to 500 characters.");

    if (!existing) {
      const title = requireText(args.title, "title");
      const siblings = await componentsOf(ctx, project._id);
      const startsAs: ComponentState = fields.state ?? (STILL.includes(kind) ? "done" : "request");
      const id = await ctx.db.insert("components", {
        projectId: project._id,
        kind,
        title,
        state: startsAs,
        ...(parentId ? { parentId } : {}),
        ...(fields.request ? { request: fields.request } : {}),
        ...(fields.body ? { body: fields.body } : {}),
        ...(typeof startAt === "number" ? { startAt } : {}),
        ...(typeof endAt === "number" ? { endAt } : {}),
        ...(allDay ? { allDay } : {}),
        ...(fields.location ? { location: fields.location } : {}),
        ...(typeof fields.planned === "number" ? { planned: fields.planned } : {}),
        ...(typeof fields.spent === "number" ? { spent: fields.spent } : {}),
        ...(fields.url ? { url: fields.url } : {}),
        ...(question ? { ask: question } : {}),
        ...(note ? { history: [{ at: now, by: args.actor, text: note }] } : {}),
        order: siblings.reduce((top, item) => Math.max(top, item.order), 0) + 1,
        createdBy: args.actor,
        updatedBy: args.actor,
        updatedAt: now,
      });
      const created = (await ctx.db.get(id))!;
      await syncEvent(ctx, created, project, args.actor);
      await log(ctx, project, args.actor, now, "component.added", `Added ${article(kind)} to "${project.title}": ${title}`);
      await indexProject(ctx, project);
      return { created: true, changed: true, component: presentComponent((await ctx.db.get(id))!, settings.timeZone) };
    }

    const { patch, diff } = buildPatch(existing, fields);
    if (Object.keys(patch).length === 0 && !note) {
      return { created: false, changed: false, component: presentComponent(existing, settings.timeZone) };
    }
    const moves: string[] = [];
    if (patch.state !== undefined) moves.push(`${existing.state} → ${patch.state}`);
    if ("chosenId" in patch) {
      const picked = candidates.find((candidate) => candidate.id === patch.chosenId);
      moves.push(picked ? `Chose ${picked.title}` : "Took the choice back");
    }
    if ("ask" in patch) moves.push(patch.ask ? `Asked: ${patch.ask.question}` : "Question answered");
    // One line a change: what moved, then why.
    const said = [...moves, ...(note ? [note] : [])];
    const lines = said.length > 0 ? [said.join(". ")] : [];
    await ctx.db.patch(existing._id, { ...patch, ...withHistory(existing, now, args.actor, lines), updatedBy: args.actor, updatedAt: now });
    const updated = (await ctx.db.get(existing._id))!;
    await syncEvent(ctx, updated, project, args.actor);
    await syncDecision(ctx, existing, updated, project, args.actor);
    const summary =
      patch.state !== undefined
        ? `"${updated.title}" on "${project.title}" is now ${patch.state}`
        : `Changed "${updated.title}" on "${project.title}": ${Object.keys(diff).join(", ") || "a note"}`;
    await log(ctx, project, args.actor, now, patch.state !== undefined ? "component.moved" : "component.updated", summary);
    await indexProject(ctx, project);
    return { created: false, changed: true, component: presentComponent((await ctx.db.get(existing._id))!, settings.timeZone) };
  },
});

const article = (kind: ComponentKind) => (kind === "event" || kind === "idea" ? `an ${kind}` : `a ${kind.replace("_", kind === "follow_up" ? "-" : " ")}`);

/**
 * Adds something a component is weighing, changes it, or takes it off. The
 * first one moves a component that was only a request on to exploring.
 */
export const upsertCandidate = internalMutation({
  args: {
    actor,
    component: v.string(),
    id: v.optional(v.string()),
    title: v.optional(v.string()),
    details: nullable(v.string()),
    url: nullable(v.string()),
    price: nullable(v.number()),
    remove: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const settings = await getSettings(ctx);
    const component = await componentById(ctx, args.component);
    const project = (await ctx.db.get(component.projectId))!;
    const candidates = component.candidates ?? [];
    const fields = {
      title: args.title === undefined ? undefined : requireText(args.title, "title"),
      details: limited(args.details, "details", MAX_DETAILS),
      url: webAddress(args.url),
      price: amount(args.price, "price"),
    };
    const show = async () => presentComponent((await ctx.db.get(component._id))!, settings.timeZone);

    if (args.id === undefined) {
      if (args.remove) throw refuse("invalid_arguments", "Pass the candidate's id to take it off.");
      const title = requireText(args.title, "title");
      // The same thing offered twice is one candidate.
      const same = candidates.find((candidate) => candidate.title === title && candidate.url === (fields.url ?? undefined));
      if (same) return { changed: false, candidate: same.id, component: await show() };
      if (candidates.length >= MAX_CANDIDATES) throw refuse("invalid_arguments", `A component weighs up to ${MAX_CANDIDATES} candidates. Take one off first.`);
      const id = crypto.randomUUID().slice(0, 8);
      const added = {
        id,
        title,
        ...(fields.details ? { details: fields.details } : {}),
        ...(fields.url ? { url: fields.url } : {}),
        ...(typeof fields.price === "number" ? { price: fields.price } : {}),
      };
      const started = component.state === "request";
      await ctx.db.patch(component._id, {
        candidates: [...candidates, added],
        ...(started ? { state: "exploring" as const, ...withHistory(component, now, args.actor, ["request → exploring"]) } : {}),
        updatedBy: args.actor,
        updatedAt: now,
      });
      await log(ctx, project, args.actor, now, "component.candidate_added", `Candidate for "${component.title}" on "${project.title}": ${title}`);
      return { changed: true, candidate: id, component: await show() };
    }

    const found = candidates.find((candidate) => candidate.id === args.id);
    if (!found) throw refuse("not_found", `"${component.title}" has no candidate with the id "${args.id}".`);
    if (args.remove) {
      if (component.chosenId === found.id) throw refuse("invalid_arguments", "That is the chosen one. Take the choice back first: pass chosen: null to upsert_component.");
      await ctx.db.patch(component._id, { candidates: candidates.filter((candidate) => candidate.id !== found.id), updatedBy: args.actor, updatedAt: now });
      await log(ctx, project, args.actor, now, "component.candidate_removed", `Took "${found.title}" off "${component.title}" on "${project.title}"`);
      return { changed: true, candidate: found.id, component: await show() };
    }
    const { patch } = buildPatch(found, fields);
    if (Object.keys(patch).length === 0) return { changed: false, candidate: found.id, component: await show() };
    await ctx.db.patch(component._id, {
      candidates: candidates.map((candidate) => (candidate.id === found.id ? { ...candidate, ...patch } : candidate)),
      updatedBy: args.actor,
      updatedAt: now,
    });
    await log(ctx, project, args.actor, now, "component.candidate_updated", `Changed the candidate "${patch.title ?? found.title}" of "${component.title}"`);
    return { changed: true, candidate: found.id, component: await show() };
  },
});

/**
 * Removes a component for good, calling off the calendar event it kept. What
 * sat under a group moves out of it and stays. A decision saved to Memory
 * stays there.
 */
export const remove = internalMutation({
  args: { actor, id: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const component = await componentById(ctx, args.id);
    const project = (await ctx.db.get(component.projectId))!;
    for (const child of (await componentsOf(ctx, project._id)).filter((item) => item.parentId === component._id)) {
      await ctx.db.patch(child._id, { parentId: undefined });
    }
    await syncEvent(ctx, { ...component, state: "dropped" }, project, args.actor);
    await ctx.db.delete(component._id);
    await log(ctx, project, args.actor, now, "component.removed", `Removed "${component.title}" from "${project.title}"`);
    await indexProject(ctx, project);
    return { removed: true };
  },
});

/**
 * Brings the older Options and Budget parts across: each decision becomes a
 * decision component with its options as candidates, and each budget line a
 * purchase. Nothing is deleted, and a row already brought across is skipped,
 * so it is safe to run again: `npx convex run components:bringAcross`.
 */
export const bringAcross = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const done = new Set((await ctx.db.query("components").collect()).map((component) => component.legacy?.id).filter(Boolean));
    const next = new Map<Id<"projects">, number>();
    const place = async (projectId: Id<"projects">) => {
      const top = next.get(projectId) ?? (await componentsOf(ctx, projectId)).reduce((most, item) => Math.max(most, item.order), 0);
      next.set(projectId, top + 1);
      return top + 1;
    };
    const made = { decisions: 0, purchases: 0 };

    for (const decision of await ctx.db.query("decisions").collect()) {
      if (done.has(decision._id) || !(await ctx.db.get(decision.projectId))) continue;
      const options = await ctx.db
        .query("decisionOptions")
        .withIndex("by_decision", (q) => q.eq("decisionId", decision._id))
        .collect();
      const state: ComponentState =
        decision.status === "decided" ? "done" : decision.status === "dropped" ? "dropped" : options.length > 0 ? "proposed" : "request";
      await ctx.db.insert("components", {
        projectId: decision.projectId,
        kind: "decision",
        title: decision.question,
        state,
        ...(decision.criteria ? { body: `What matters: ${decision.criteria}` } : {}),
        candidates: options.map((option) => ({
          id: option._id,
          title: option.title,
          ...(option.details ? { details: option.details } : {}),
          ...(option.url ? { url: option.url } : {}),
          ...(option.price !== undefined ? { price: option.price } : {}),
        })),
        ...(decision.chosenOptionId ? { chosenId: decision.chosenOptionId } : {}),
        ...(decision.why ? { why: decision.why } : {}),
        ...(decision.knowledgeId ? { knowledgeId: decision.knowledgeId } : {}),
        legacy: { table: "decisions", id: decision._id },
        order: await place(decision.projectId),
        createdBy: decision.createdBy,
        updatedBy: decision.updatedBy,
        updatedAt: decision.updatedAt,
        createdAt: decision.createdAt ?? decision._creationTime,
      });
      made.decisions++;
    }

    for (const line of await ctx.db.query("budgetLines").collect()) {
      if (done.has(line._id) || !(await ctx.db.get(line.projectId))) continue;
      await ctx.db.insert("components", {
        projectId: line.projectId,
        kind: "purchase",
        title: line.title,
        state: line.bought ? "done" : "committed",
        ...(line.note ? { body: line.note } : {}),
        ...(line.planned !== undefined ? { planned: line.planned } : {}),
        ...(line.spent !== undefined ? { spent: line.spent } : {}),
        ...(line.url ? { url: line.url } : {}),
        legacy: { table: "budgetLines", id: line._id },
        order: await place(line.projectId),
        createdBy: line.createdBy,
        updatedBy: line.updatedBy,
        updatedAt: line.updatedAt,
        createdAt: line.createdAt ?? line._creationTime,
      });
      made.purchases++;
    }
    if (made.decisions + made.purchases > 0) {
      await ctx.db.insert("activityEvents", {
        activityType: "component.brought_across",
        actor: { kind: "import", source: "project-parts" },
        at: now,
        summary: `Brought ${made.decisions} decisions and ${made.purchases} budget lines across as components`,
      });
    }
    return made;
  },
});
