"use client";

import {
  ArrowsClockwise,
  BookOpen,
  CalendarBlank,
  ChartLineUp,
  ChatCircle,
  Check,
  CheckSquare,
  EnvelopeSimple,
  FileText,
  FolderSimple,
  Hourglass,
  Kanban,
  Lightbulb,
  ListNumbers,
  MapPin,
  NoteBlank,
  Paperclip,
  Question,
  Receipt,
  Repeat,
  Ruler,
  Scales,
  ShoppingBag,
  SquaresFour,
  User,
  Users,
  Wrench,
  type Icon,
} from "@phosphor-icons/react";
import { api } from "@convex/_generated/api";
import { COMPONENT_KINDS, COMPONENT_STATES, DUE_KINDS, HOLDER_KINDS, STILL_KINDS, type ComponentKind, type ComponentState } from "@skippy/shared";
import type { FunctionReturnType } from "convex/server";
import { useMutation } from "convex/react";
import { useState, type FormEvent, type ReactNode } from "react";
import { EventRow } from "./calendar-parts";
import { MarkdownText } from "./markdown";
import { button, card, Panel, primaryButton, problem, Quiet, showClock, showDay, showMoney, showTime } from "./parts";
import { PlaceLink } from "./place";

/**
 * What a Thing is made of, as its page shows it: the dossier. Each component
 * is a card that says what it is, where it stands and what it is waiting on.
 * The ones waiting on the owner come first, with the question on the card and
 * the buttons to answer it; then what is being worked on; then what is
 * settled, folded to a line each. Claude chooses and moves the components;
 * everything it does can be changed or undone here.
 *
 * Two views are worked out from the components and never kept: the itinerary,
 * from everything with a time, and the budget, from everything with a cost.
 */

type Page = NonNullable<FunctionReturnType<typeof api.viewer.project>>;
export type Component = Page["components"][number];
type Candidate = Component["candidates"][number];

const field = "rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm";
const quiet = "text-sm font-medium text-muted underline underline-offset-2 hover:text-foreground disabled:opacity-40";

const KINDS: Record<ComponentKind, { label: string; icon: Icon }> = {
  purchase: { label: "Purchase", icon: ShoppingBag },
  event: { label: "Event", icon: CalendarBlank },
  decision: { label: "Decision", icon: Scales },
  question: { label: "Question", icon: Question },
  message: { label: "Message", icon: EnvelopeSimple },
  note: { label: "Note", icon: NoteBlank },
  group: { label: "Group", icon: FolderSimple },
  follow_up: { label: "Follow-up", icon: Hourglass },
  document: { label: "Document", icon: FileText },
  spec: { label: "Spec", icon: Ruler },
  reference: { label: "Reference", icon: Paperclip },
  person: { label: "Person", icon: User },
  place: { label: "Place", icon: MapPin },
  habit: { label: "Habit", icon: Repeat },
  bill: { label: "Bill", icon: Receipt },
  metric: { label: "Metric", icon: ChartLineUp },
  idea: { label: "Idea", icon: Lightbulb },
  checklist: { label: "Checklist", icon: CheckSquare },
  parts_list: { label: "Parts list", icon: Wrench },
  roster: { label: "Roster", icon: Users },
  pipeline: { label: "Pipeline", icon: Kanban },
  log: { label: "Log", icon: BookOpen },
  board: { label: "Board", icon: SquaresFour },
  procedure: { label: "Procedure", icon: ListNumbers },
  routine: { label: "Routine", icon: ArrowsClockwise },
};

/** What each state is called. A kind names its own where the plain word would mislead. */
const STATES: Record<ComponentState, string> = {
  request: "Asked",
  exploring: "Looking",
  proposed: "Ready for you",
  committed: "Chosen",
  done: "Done",
  dropped: "Dropped",
};
const STATES_OF: Partial<Record<ComponentKind, Partial<Record<ComponentState, string>>>> = {
  purchase: { committed: "To buy", done: "Bought" },
  event: { committed: "Set", done: "Happened" },
  decision: { done: "Decided" },
  question: { proposed: "Answer ready", done: "Answered" },
  message: { proposed: "Draft ready", committed: "Approved", done: "Sent" },
  follow_up: { committed: "Waiting", proposed: "Check back", done: "Heard back" },
  document: { exploring: "Drafting", proposed: "Draft ready", committed: "Approved", done: "Final" },
  spec: { request: "Needed", exploring: "Looking it up", done: "Set" },
  person: { request: "Not asked yet", committed: "Invited", done: "Answered" },
  place: { done: "Set" },
  habit: { committed: "Going", done: "Finished" },
  bill: { committed: "To pay", proposed: "Due", done: "Paid" },
  metric: { committed: "Tracking", proposed: "Entry due", done: "Finished" },
  idea: { request: "Idea", proposed: "Ready to become something", done: "Became something" },
  checklist: { request: "Fresh", committed: "In use", done: "Complete" },
  parts_list: { exploring: "Gathering", proposed: "Needs a choice", done: "Complete" },
  roster: { exploring: "Gathering", done: "Everyone answered" },
  pipeline: { request: "Empty", committed: "Moving", done: "All through" },
  procedure: { proposed: "Steps proposed", committed: "Ready", exploring: "In a run" },
  routine: { committed: "Going", done: "Finished" },
};
const stateWord = (component: Pick<Component, "kind" | "state">) => STATES_OF[component.kind]?.[component.state] ?? STATES[component.state];

const STATE_STYLE: Record<ComponentState, string> = {
  request: "bg-foreground/[0.06] text-foreground/70",
  exploring: "bg-tag-blue/15 text-blue-800 dark:text-blue-300",
  proposed: "bg-orange-500/15 text-orange-800 dark:text-orange-300",
  committed: "bg-green-600/10 text-green-800 dark:text-green-300",
  done: "bg-foreground/[0.06] text-foreground/60",
  dropped: "bg-foreground/[0.04] text-foreground/45 line-through",
};

function StatePill({ component }: { component: Pick<Component, "kind" | "state"> }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATE_STYLE[component.state]}`}>
      {component.state === "done" ? <Check aria-hidden size={11} weight="bold" /> : null}
      {component.state === "exploring" ? <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-tag-blue" /> : null}
      {stateWord(component)}
    </span>
  );
}

/** A note and a group hold what they hold: they have no state worth showing. */
const still = (component: Pick<Component, "kind">) => STILL_KINDS.includes(component.kind);
const settled = (component: Component) => component.state === "done" && !component.waiting;

/** "Sat, Nov 28 · 7:30 PM", or the day alone when it is all day. */
function whenText(component: Pick<Component, "start" | "end" | "allDay">): string | undefined {
  if (!component.start) return undefined;
  const day = showDay(component.start.date);
  if (component.allDay) return component.end && component.end.date !== component.start.date ? `${day} to ${showDay(component.end.date)}` : day;
  return `${day} · ${showClock(component.start.time)}`;
}

function costText(component: Pick<Component, "planned" | "spent">): string | undefined {
  if (component.spent !== undefined) return `${showMoney(component.spent)} spent`;
  if (component.planned !== undefined) return `${showMoney(component.planned)} planned`;
  return undefined;
}

/** A hook for one write at a time, with what went wrong if it did. */
function useAttempt() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function attempt(change: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(undefined);
    try {
      await change();
      return true;
    } catch (caught) {
      setError(problem(caught));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, attempt };
}

export function Dossier({
  page,
  about,
  onAbout,
}: {
  page: Page;
  /** The component the box at the foot is pointed at, if one is. */
  about?: string;
  /** Points the box at a component, so the next message is about it. */
  onAbout: (id: string | undefined) => void;
}) {
  const live = page.components.filter((component) => component.state !== "dropped");
  const waiting = live.filter((component) => component.waiting);
  const working = live.filter((component) => !component.waiting && !still(component) && !settled(component));
  const done = live.filter((component) => !still(component) && settled(component));
  const notes = live.filter((component) => still(component) && !component.waiting);
  const dropped = page.components.filter((component) => component.state === "dropped");
  const groups = new Map(page.components.filter((component) => HOLDER_KINDS.includes(component.kind)).map((group) => [String(group.id), group.title]));
  const cards = (list: Component[], folded?: boolean) => (
    <ul className="space-y-2.5">
      {list.map((component) => (
        <ComponentCard
          key={component.id}
          component={component}
          group={component.parent ? groups.get(String(component.parent)) : undefined}
          folded={folded}
          pointed={about === component.id}
          onAbout={onAbout}
        />
      ))}
    </ul>
  );

  return (
    <div className="space-y-10">
      {waiting.length > 0 ? (
        <Panel title="Waiting on you" note={`${waiting.length}`} bare>
          {cards(waiting)}
        </Panel>
      ) : null}
      {working.length > 0 ? (
        <Panel title="In the works" bare>
          {cards(working)}
        </Panel>
      ) : null}
      {page.components.length === 0 ? (
        <Panel title="In the works" bare>
          <Quiet>Nothing here yet. Say what you need in the box below, and what it takes will gather here.</Quiet>
        </Panel>
      ) : null}
      <Itinerary page={page} />
      <Budget page={page} />
      {done.length > 0 ? (
        <Panel title="Settled" note={`${done.length}`} bare>
          {cards(done, true)}
        </Panel>
      ) : null}
      {notes.length > 0 ? (
        <Panel title="Notes" bare>
          {cards(notes, true)}
        </Panel>
      ) : null}
      {dropped.length > 0 ? (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-muted">{dropped.length} dropped</summary>
          <div className="mt-3">{cards(dropped, true)}</div>
        </details>
      ) : null}
      <AddComponent project={page.project.slug} />
    </div>
  );
}

/**
 * One component. Folded, it is a line that opens; otherwise the whole card:
 * what was asked, its time, place and cost, the question it is asking, what
 * is known, what it is weighing, and what can be done with it next.
 */
function ComponentCard({
  component,
  group,
  folded,
  pointed,
  onAbout,
}: {
  component: Component;
  group?: string;
  folded?: boolean;
  pointed: boolean;
  onAbout: (id: string | undefined) => void;
}) {
  const [open, setOpen] = useState(!folded);
  const [editing, setEditing] = useState(false);
  const Kind = KINDS[component.kind].icon;
  const when = whenText(component);
  const cost = costText(component);
  const chosen = component.candidates.find((candidate) => candidate.chosen);
  const facts: ReactNode[] = [];
  if (when) facts.push(when);
  if (component.location) facts.push(<PlaceLink key="place" location={component.location} />);
  if (cost) facts.push(cost);
  if (component.url) {
    facts.push(
      <a key="link" href={component.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
        {hostOf(component.url)}
      </a>,
    );
  }
  // Folded, the line says the one thing that settles it: what was chosen, or when, or what it cost.
  const gist = chosen?.title ?? when ?? cost;

  return (
    <li id={`component-${component.id}`} className={`scroll-mt-24 ${card} ${pointed ? "border-foreground/40" : ""} ${component.waiting ? "border-orange-400/60" : ""}`}>
      <div className="flex items-start gap-3 py-4 pr-4 pl-5">
        <Kind aria-hidden size={18} className="mt-[0.2em] shrink-0 text-foreground/60" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="min-w-0 text-left font-semibold">
              {component.title}
              {!open && gist ? <span className="font-normal text-muted"> · {gist}</span> : null}
            </button>
            <span className="flex shrink-0 items-center gap-2">
              {group ? <span className="text-xs font-medium text-muted">{group}</span> : null}
              {still(component) ? <span className="text-xs font-medium text-muted">{KINDS[component.kind].label}</span> : <StatePill component={component} />}
            </span>
          </div>
          {open ? (
            editing ? (
              <EditComponent component={component} onDone={() => setEditing(false)} />
            ) : (
              <>
                {component.request && component.request.trim() !== component.title.trim() ? (
                  <p className="mt-1 text-sm text-muted">You asked: {component.request}</p>
                ) : null}
                {facts.length > 0 ? (
                  <p className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1 text-sm">
                    {facts.map((fact, index) => (
                      <span key={index} className="flex gap-2">
                        {index > 0 ? <span aria-hidden className="text-muted">·</span> : null}
                        {fact}
                      </span>
                    ))}
                  </p>
                ) : null}
                {component.ask ? <Ask component={component} /> : null}
                {component.body ? <Body text={component.body} /> : null}
                {component.candidates.length > 0 ? <Candidates component={component} /> : null}
                {component.why ? <p className="mt-3 text-sm text-foreground/80">Why: {component.why}</p> : null}
                <Actions component={component} pointed={pointed} onAbout={onAbout} onEdit={() => setEditing(true)} />
                {component.history.length > 0 ? (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs font-medium text-muted">How it got here</summary>
                    <ol className="mt-2 space-y-1.5 text-sm">
                      {component.history.map((entry, index) => (
                        <li key={index}>
                          {entry.text}
                          <span className="text-xs text-muted">
                            {" "}
                            · {entry.by} · {showTime(entry.at)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </details>
                ) : null}
              </>
            )
          ) : null}
        </div>
      </div>
    </li>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Link";
  }
}

/** What is known so far, cut to a few lines until asked for. */
function Body({ text }: { text: string }) {
  const [all, setAll] = useState(false);
  const long = text.length > 500 || text.split("\n").length > 8;
  return (
    <div className="mt-3">
      <div className={long && !all ? "max-h-40 overflow-hidden" : undefined}>
        <MarkdownText text={text} className="text-[0.9375rem] leading-6 text-foreground/85" />
      </div>
      {long ? (
        <button type="button" onClick={() => setAll(!all)} className={`mt-1 ${quiet}`}>
          {all ? "Show less" : "Show all"}
        </button>
      ) : null}
    </div>
  );
}

/**
 * The question a component is asking. A choice is one press; anything else is
 * typed. The answer goes to the Thing's chat as the owner's next message, and
 * the question comes off the card.
 */
function Ask({ component }: { component: Component }) {
  const answer = useMutation(api.viewerChat.answerAsk);
  const [text, setText] = useState("");
  const { busy, error, attempt } = useAttempt();
  const send = (words: string) => attempt(() => answer({ id: component.id, answer: words }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (text.trim() && (await send(text))) setText("");
  }

  return (
    <div className="mt-3 rounded-lg bg-orange-500/[0.08] px-3.5 py-3">
      <p className="font-semibold">{component.ask!.question}</p>
      {component.ask!.choices.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {component.ask!.choices.map((choice) => (
            <button key={choice} type="button" disabled={busy} onClick={() => send(choice)} className={button}>
              {choice}
            </button>
          ))}
        </div>
      ) : null}
      <form onSubmit={submit} className="mt-2 flex gap-2">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={component.ask!.choices.length > 0 ? "Or say something else" : "Your answer"}
          aria-label={`Answer: ${component.ask!.question}`}
          className={`min-w-0 flex-1 ${field}`}
        />
        <button type="submit" disabled={busy || !text.trim()} className={primaryButton}>
          Answer
        </button>
      </form>
      {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
    </div>
  );
}

/** What a component is weighing, side by side, each with a button to choose it. */
function Candidates({ component }: { component: Component }) {
  const save = useMutation(api.viewer.saveComponent);
  const change = useMutation(api.viewer.saveCandidate);
  const { busy, error, attempt } = useAttempt();
  const open = component.state !== "done" && component.state !== "dropped";
  return (
    <div className="mt-3">
      <ul className={`grid gap-2.5 ${component.candidates.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {component.candidates.map((candidate) => (
          <li
            key={candidate.id}
            className={`flex flex-col rounded-lg border px-3.5 py-3 ${candidate.chosen ? "border-foreground bg-foreground/[0.03]" : "border-line"}`}
          >
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 font-semibold">
                {candidate.url ? (
                  <a href={candidate.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                    {candidate.title}
                  </a>
                ) : (
                  candidate.title
                )}
              </p>
              {candidate.price !== undefined ? <span className="shrink-0 font-semibold">{showMoney(candidate.price)}</span> : null}
            </div>
            {candidate.details ? <MarkdownText text={candidate.details} className="mt-1 text-sm leading-6 text-foreground/75" /> : null}
            <div className="mt-auto flex items-center gap-3 pt-3">
              {candidate.chosen ? (
                <>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold">
                    <Check aria-hidden size={14} weight="bold" />
                    Chosen
                  </span>
                  <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, chosen: null }))} className={quiet}>
                    Take it back
                  </button>
                </>
              ) : open ? (
                <>
                  <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, chosen: candidate.id }))} className={button}>
                    Choose
                  </button>
                  <RemoveCandidate candidate={candidate} busy={busy} onRemove={() => attempt(() => change({ component: component.id, id: candidate.id, remove: true }))} />
                </>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
    </div>
  );
}

function RemoveCandidate({ candidate, busy, onRemove }: { candidate: Candidate; busy: boolean; onRemove: () => void }) {
  return (
    <button type="button" disabled={busy} onClick={onRemove} aria-label={`Take ${candidate.title} off the list`} className={quiet}>
      Not this one
    </button>
  );
}

/** What moves a component on from where it stands, in one button, and what it says. */
function nextStep(component: Component): { label: string; state: ComponentState; askSpent?: boolean } | undefined {
  if (still(component) || component.state === "dropped" || component.state === "done") return undefined;
  if (component.kind === "purchase") return component.state === "committed" ? { label: "Mark bought", state: "done", askSpent: true } : undefined;
  if (component.kind === "event") return component.state === "committed" ? undefined : component.start ? { label: "Mark it set", state: "committed" } : undefined;
  if (component.kind === "message") {
    if (component.state === "proposed") return { label: "Approve the draft", state: "committed" };
    if (component.state === "committed") return { label: "Mark sent", state: "done" };
    return undefined;
  }
  if (component.kind === "question") return component.state === "proposed" ? { label: "That answers it", state: "done" } : undefined;
  return undefined;
}

function Actions({ component, pointed, onAbout, onEdit }: { component: Component; pointed: boolean; onAbout: (id: string | undefined) => void; onEdit: () => void }) {
  const save = useMutation(api.viewer.saveComponent);
  const remove = useMutation(api.viewer.removeComponent);
  const { busy, error, attempt } = useAttempt();
  const [spent, setSpent] = useState<string>();
  const [removing, setRemoving] = useState(false);
  const next = nextStep(component);

  async function settle(event: FormEvent) {
    event.preventDefault();
    const amount = spent?.trim() ? Number(spent) : undefined;
    if (amount !== undefined && !Number.isFinite(amount)) return;
    if (await attempt(() => save({ id: component.id, state: "done", ...(amount !== undefined ? { spent: amount } : {}) }))) setSpent(undefined);
  }

  if (removing) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="flex-1">Remove “{component.title}” for good? Drop it instead to keep it on file.</span>
        <button type="button" disabled={busy} onClick={() => attempt(() => remove({ id: component.id }))} className={button}>
          Remove
        </button>
        <button type="button" onClick={() => setRemoving(false)} className={button}>
          Keep
        </button>
      </div>
    );
  }
  return (
    <div className="mt-3">
      {spent !== undefined ? (
        <form onSubmit={settle} className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            What it cost
            <input
              value={spent}
              onChange={(event) => setSpent(event.target.value)}
              inputMode="decimal"
              placeholder={component.planned !== undefined ? String(component.planned) : "0"}
              autoFocus
              className={`w-28 ${field}`}
            />
          </label>
          <button type="submit" disabled={busy} className={primaryButton}>
            Bought
          </button>
          <button type="button" onClick={() => setSpent(undefined)} className={button}>
            Cancel
          </button>
        </form>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {next && spent === undefined ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => (next.askSpent ? setSpent(component.planned !== undefined ? String(component.planned) : "") : attempt(() => save({ id: component.id, state: next.state })))}
            className={button}
          >
            {next.label}
          </button>
        ) : null}
        <button type="button" onClick={() => onAbout(pointed ? undefined : component.id)} className={`inline-flex items-center gap-1 ${quiet}`}>
          <ChatCircle aria-hidden size={14} />
          {pointed ? "Asking about this" : "Ask about this"}
        </button>
        <button type="button" onClick={onEdit} className={quiet}>
          Edit
        </button>
        {component.state === "dropped" ? (
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: still(component) ? "done" : "request" }))} className={quiet}>
            Bring it back
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "dropped" }))} className={quiet}>
            Drop
          </button>
        )}
        <button type="button" onClick={() => setRemoving(true)} className={quiet}>
          Remove
        </button>
      </div>
      {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
    </div>
  );
}

/** A component's own fields, for the owner to put right: its words, where it stands, when, where and what it costs. */
function EditComponent({ component, onDone }: { component: Component; onDone: () => void }) {
  const save = useMutation(api.viewer.saveComponent);
  const { busy, error, attempt } = useAttempt();
  const [title, setTitle] = useState(component.title);
  const [state, setState] = useState<ComponentState>(component.state);
  const [body, setBody] = useState(component.body ?? "");
  const [start, setStart] = useState(component.start ? (component.allDay ? component.start.date : `${component.start.date}T${component.start.time}`) : "");
  const [place, setPlace] = useState(component.location ?? "");
  const [planned, setPlanned] = useState(component.planned?.toString() ?? "");
  const [spent, setSpent] = useState(component.spent?.toString() ?? "");
  const [url, setUrl] = useState(component.url ?? "");
  const money = (text: string) => (text.trim() === "" ? null : Number(text));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const done = await attempt(() =>
      save({
        id: component.id,
        title,
        ...(state !== component.state ? { state } : {}),
        body: body.trim() ? body : null,
        startAt: start.trim() ? start.trim() : null,
        location: place.trim() ? place : null,
        planned: money(planned),
        spent: money(spent),
        url: url.trim() ? url.trim() : null,
      }),
    );
    if (done) onDone();
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3">
      <label className="block text-sm">
        Title
        <input value={title} onChange={(event) => setTitle(event.target.value)} required className={`mt-1 w-full ${field}`} />
      </label>
      {still(component) ? null : (
        <label className="block text-sm">
          Where it stands
          <select value={state} onChange={(event) => setState(event.target.value as ComponentState)} className={`mt-1 block ${field}`}>
            {COMPONENT_STATES.map((value) => (
              <option key={value} value={value}>
                {STATES_OF[component.kind]?.[value] ?? STATES[value]}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block text-sm">
        {component.kind === "message" ? "The draft" : component.kind === "note" ? "Text" : "What is known"}
        <textarea value={body} onChange={(event) => setBody(event.target.value)} rows={Math.min(Math.max(body.split("\n").length + 1, 3), 16)} className={`mt-1 w-full ${field}`} />
      </label>
      {still(component) ? null : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            When
            <input value={start} onChange={(event) => setStart(event.target.value)} placeholder="2026-12-18 or 2026-12-18T19:30" className={`mt-1 w-full ${field}`} />
          </label>
          <label className="block text-sm">
            Where
            <input value={place} onChange={(event) => setPlace(event.target.value)} className={`mt-1 w-full ${field}`} />
          </label>
          <label className="block text-sm">
            Planned cost
            <input value={planned} onChange={(event) => setPlanned(event.target.value)} inputMode="decimal" className={`mt-1 w-full ${field}`} />
          </label>
          <label className="block text-sm">
            Spent
            <input value={spent} onChange={(event) => setSpent(event.target.value)} inputMode="decimal" className={`mt-1 w-full ${field}`} />
          </label>
          <label className="block text-sm sm:col-span-2">
            Link
            <input type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…" className={`mt-1 w-full ${field}`} />
          </label>
        </div>
      )}
      {error ? <p className="text-sm text-red-700 dark:text-red-300">{error}</p> : null}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primaryButton}>
          Save
        </button>
        <button type="button" onClick={onDone} className={button}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * Everything with a time, in order: the Thing's events that are set, by day,
 * and under them what has a time in mind but is not settled yet. Shown once
 * there is more than one, or for a Thing that ends on a date.
 */
function Itinerary({ page }: { page: Page }) {
  const onCalendar = new Set(page.events.map((event) => String(event.id)));
  const pending = page.components
    .filter((component) => component.start && !DUE_KINDS.includes(component.kind) && component.state !== "dropped" && component.state !== "done" && !(component.eventId && onCalendar.has(String(component.eventId))))
    .sort((a, b) => a.start!.at.localeCompare(b.start!.at));
  const plan = page.project.finish === "date";
  const count = page.events.length + pending.length;
  if (count === 0 || (count < 2 && !plan && pending.length > 0)) return null;
  const days = new Map<string, Page["events"]>();
  for (const event of page.events) days.set(event.start.date, [...(days.get(event.start.date) ?? []), event]);
  return (
    <Panel title={plan || pending.length > 0 ? "Itinerary" : "Coming up"} note={`${page.events.length} set${pending.length > 0 ? ` · ${pending.length} not yet` : ""}`}>
      <div className="space-y-6">
        {[...days].map(([day, list]) => (
          <div key={day}>
            <h3 className="mb-2 text-sm font-medium text-foreground/60">{showDay(day)}</h3>
            <ul className="space-y-2">
              {list.map((event) => (
                <EventRow key={event.id} event={event} showProject={false} />
              ))}
            </ul>
          </div>
        ))}
        {pending.length > 0 ? (
          <div>
            <h3 className="mb-2 text-sm font-medium text-foreground/60">Not set yet</h3>
            <ul className="space-y-2">
              {pending.map((component) => (
                <li key={component.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg border border-dashed border-line px-3 py-2">
                  <a href={`#component-${component.id}`} className="min-w-0 flex-1 font-medium underline-offset-2 hover:underline">
                    {component.title}
                  </a>
                  <span className="text-sm text-muted">{whenText(component)}</span>
                  <StatePill component={component} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

/** Everything with a cost, added up against the total when there is one. */
function Budget({ page }: { page: Page }) {
  const costed = page.components.filter((component) => component.state !== "dropped" && (component.planned !== undefined || component.spent !== undefined));
  const { total, planned, spent } = page.budget;
  if (costed.length === 0 && total === undefined) return null;
  const over = total !== undefined && Math.max(planned, spent) > total;
  return (
    <Panel title="Budget" note={total !== undefined ? `of ${showMoney(total)}` : undefined}>
      <p className="text-base">
        <span className="font-semibold">{showMoney(spent)}</span> spent · <span className="font-semibold">{showMoney(planned)}</span> planned
        {total !== undefined ? <span className={over ? "text-red-700 dark:text-red-300" : "text-muted"}> · {over ? `${showMoney(Math.max(planned, spent) - total)} over` : `${showMoney(total - Math.max(planned, spent))} left`}</span> : null}
      </p>
      {total !== undefined && total > 0 ? (
        <div aria-hidden className="mt-3 h-2 overflow-hidden rounded-full bg-foreground/[0.08]">
          <div className={`h-full rounded-full ${over ? "bg-red-600" : "bg-foreground"}`} style={{ width: `${Math.min((Math.max(planned, spent) / total) * 100, 100)}%` }} />
        </div>
      ) : null}
      {costed.length > 0 ? (
        <ul className="mt-4 divide-y divide-line text-sm">
          {costed.map((component) => (
            <li key={component.id} className="flex items-baseline gap-3 py-2">
              <a href={`#component-${component.id}`} className={`min-w-0 flex-1 truncate underline-offset-2 hover:underline ${component.state === "done" ? "text-muted" : ""}`}>
                {component.title}
              </a>
              <span className="shrink-0 text-muted">{stateWord(component)}</span>
              <span className="w-24 shrink-0 text-right font-medium">{showMoney(component.spent ?? component.planned ?? 0)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </Panel>
  );
}

/** One line to add a component by hand. Claude adds most of them; this is for the one you already know. */
function AddComponent({ project }: { project: string }) {
  const save = useMutation(api.viewer.saveComponent);
  const { busy, error, attempt } = useAttempt();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ComponentKind>("purchase");
  const [title, setTitle] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (title.trim() && (await attempt(() => save({ project, kind, title })))) {
      setTitle("");
      setOpen(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={quiet}>
        Add something by hand
      </button>
    );
  }
  return (
    <form onSubmit={submit}>
      <div className="flex flex-wrap gap-2">
        <select value={kind} onChange={(event) => setKind(event.target.value as ComponentKind)} aria-label="Kind" className={field}>
          {COMPONENT_KINDS.map((value) => (
            <option key={value} value={value}>
              {KINDS[value].label}
            </option>
          ))}
        </select>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="What it is" aria-label="Title" autoFocus className={`min-w-48 flex-1 ${field}`} />
        <button type="submit" disabled={busy || !title.trim()} className={button}>
          Add
        </button>
        <button type="button" onClick={() => setOpen(false)} className={button}>
          Cancel
        </button>
      </div>
      {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
    </form>
  );
}
