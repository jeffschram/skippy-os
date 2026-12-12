/**
 * The kinds of record that can be pointed at, linked together and found by
 * search. Convex and the MCP tools both read these lists.
 */
export const ENTITY_TYPES = [
  "project",
  "phase",
  "task",
  "goal",
  "area",
  "person",
  "company",
  "knowledge",
  "event",
  "recurrence",
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

/** Where ingestion reads from. */
export const INGEST_SOURCES = ["google_calendar", "gmail", "imessage"] as const;
export type IngestSource = (typeof INGEST_SOURCES)[number];

/** The kinds that search covers. */
export const SEARCHABLE_TYPES = ["project", "task", "person", "company", "knowledge", "event", "recurrence"] as const;
export type SearchableType = (typeof SEARCHABLE_TYPES)[number];

export const KNOWLEDGE_KINDS = ["note", "link", "memory", "decision", "principle", "question"] as const;
export type KnowledgeKind = (typeof KNOWLEDGE_KINDS)[number];

/** How two records can be related. Read as "from <relation> to". */
export const RELATIONS = [
  "belongs_to",
  "supports",
  "related_to",
  "mentions",
  "assigned_to",
  "works_at",
  "client_of",
  "depends_on",
  "blocked_by",
  "waiting_on",
  "follow_up_with",
  "spawned_from",
] as const;
export type Relation = (typeof RELATIONS)[number];

/**
 * What a Thing (a project) is made of. A component is a noun with a life of
 * its own: it starts as a request and is worked forward by its skill (see
 * plugin/skills/skippy-dossier/components). The first seven have cards of
 * their own; the rest are drawn with the plain card until theirs are built.
 * A task, a task list, a plan, the itinerary, the budget and the brief are
 * components to the owner too, but are kept as tasks, phases, status reports
 * and views worked out by the page, so they are not in this list.
 */
export const COMPONENT_KINDS = [
  "purchase",
  "event",
  "decision",
  "question",
  "message",
  "note",
  "group",
  "follow_up",
  "document",
  "spec",
  "reference",
  "person",
  "place",
  "habit",
  "bill",
  "metric",
  "idea",
  "checklist",
  "parts_list",
  "roster",
  "pipeline",
  "log",
  "board",
  "procedure",
  "routine",
] as const;
export type ComponentKind = (typeof COMPONENT_KINDS)[number];
/** The kinds that hold other components under them, through a component's parent. */
export const HOLDER_KINDS: readonly ComponentKind[] = ["group", "parts_list", "roster", "board", "routine"];
/** The kinds that hold what they hold and have no state worth showing. */
export const STILL_KINDS: readonly ComponentKind[] = ["note", "group", "reference", "log", "board"];
/** The kinds whose date is when something is due, not when something happens, so the itinerary leaves them out. */
export const DUE_KINDS: readonly ComponentKind[] = ["bill", "follow_up"];

/**
 * Where a component stands. "request": asked, nothing found yet. "exploring":
 * being looked into, with candidates as they turn up. "proposed": a shortlist
 * or a draft is ready and waits on the owner. "committed": chosen, booked or
 * approved. "done": bought, happened, decided, answered or sent. "dropped":
 * no longer wanted. A component can move back as well as forward.
 */
export const COMPONENT_STATES = ["request", "exploring", "proposed", "committed", "done", "dropped"] as const;
export type ComponentState = (typeof COMPONENT_STATES)[number];
