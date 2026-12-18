"use client";

import {
  ArrowsClockwise,
  ArrowSquareOut,
  BookOpen,
  CalendarBlank,
  CaretRight,
  ChartLineUp,
  ChatCircle,
  Check,
  CheckSquare,
  Clock,
  DotsThree,
  EnvelopeSimple,
  FileText,
  FolderSimple,
  Hourglass,
  Image as ImageIcon,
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
import { COMPONENT_STATES, HOLDER_KINDS, STILL_KINDS, type ComponentKind, type ComponentState } from "@skippy/shared";
import type { FunctionReturnType } from "convex/server";
import { useMutation } from "convex/react";
import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react";
import { MarkdownText } from "./markdown";
import { button, primaryButton, problem, showClock, showDay, showMoney, showTime } from "./parts";
import { PlaceLink } from "./place";

/**
 * One component of a Thread, drawn the way its kind calls for. Every card has
 * the same frame: a round icon, the title, and under them what the kind
 * keeps. A purchase shows what it is weighing with a button on each; a
 * checklist shows its lines to tick; a bill shows who is owed what by when.
 * What the next move is shows as a button on the card, never as a label.
 *
 * The frame and the pieces follow the "v3" sheets in the Paper file.
 */

type Page = NonNullable<FunctionReturnType<typeof api.viewer.thread>>;
export type Component = Page["components"][number];
type Candidate = Component["candidates"][number];
type Item = Component["items"][number];

/** The Thread the cards belong to, for the few buttons that add something beside a card. */
export const ThreadSlug = createContext("");
const useThreadSlug = () => useContext(ThreadSlug);

export const field = "rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm";
export const quiet = "text-sm font-medium text-muted underline underline-offset-2 hover:text-foreground disabled:opacity-40";
/** The small black pill on a row: Choose, Invite, Answer. */
const rowButton = "shrink-0 rounded-full bg-foreground px-3 py-1.5 text-xs font-semibold text-background hover:bg-foreground/85 disabled:opacity-40";
/** The black and the outlined pill under a card's body: Buy and Bought, Approve and Edit. */
const act = "inline-flex items-center gap-1 rounded-full bg-foreground px-3.5 py-1.5 text-xs font-semibold text-background hover:bg-foreground/85 disabled:opacity-40";
const actQuiet = "rounded-full border border-foreground/20 px-3.5 py-1.5 text-xs font-semibold hover:bg-foreground/5 disabled:opacity-40";
/** A typed answer or a new line: one rounded box. */
const lineInput = "w-full rounded-full border border-line bg-card px-3 py-1.5 text-sm placeholder:text-muted";
const fine = "text-xs text-muted";

export const KINDS: Record<ComponentKind, { label: string; icon: Icon }> = {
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
export const STATES: Record<ComponentState, string> = {
  request: "Asked",
  exploring: "Looking",
  proposed: "Ready for you",
  committed: "Chosen",
  done: "Done",
  dropped: "Dropped",
};
export const STATES_OF: Partial<Record<ComponentKind, Partial<Record<ComponentState, string>>>> = {
  purchase: { committed: "To buy", done: "Bought" },
  event: { committed: "Set", done: "Happened" },
  decision: { done: "Decided" },
  question: { proposed: "Answer ready", done: "Answered" },
  message: { exploring: "Drafting", proposed: "Draft ready", committed: "Approved", done: "Sent" },
  follow_up: { committed: "Waiting", proposed: "Check back", done: "Heard back" },
  document: { exploring: "Drafting", proposed: "Draft ready", committed: "Approved", done: "Final" },
  spec: { request: "Needed", exploring: "Looking it up", done: "Set" },
  person: { request: "Not asked yet", committed: "Invited", done: "Coming", dropped: "Not coming" },
  place: { done: "Set" },
  habit: { request: "Not started", committed: "Going", done: "Finished" },
  bill: { request: "Upcoming", committed: "To pay", proposed: "Due", done: "Paid" },
  metric: { request: "No entries yet", committed: "Tracking", proposed: "Entry due", done: "Finished" },
  idea: { request: "Idea", proposed: "Ready to become something", done: "Became something" },
  checklist: { request: "Fresh", committed: "In use", done: "Complete" },
  parts_list: { exploring: "Gathering", proposed: "Needs a choice", done: "Complete" },
  roster: { exploring: "Gathering", done: "Everyone answered" },
  pipeline: { request: "Empty", committed: "Moving", done: "All through" },
  procedure: { proposed: "Steps proposed", committed: "Ready", exploring: "In a run" },
  routine: { committed: "Going", done: "Finished" },
};
export const stateWord = (component: Pick<Component, "kind" | "state">) => STATES_OF[component.kind]?.[component.state] ?? STATES[component.state];

/** A note and a group hold what they hold: they have no state worth showing. */
export const still = (component: Pick<Component, "kind">) => STILL_KINDS.includes(component.kind);
export const holds = (component: Pick<Component, "kind">) => HOLDER_KINDS.includes(component.kind);
export const settled = (component: Component) => component.state === "done" && !component.waiting;

/** Today as the owner's clock has it, YYYY-MM-DD. */
export function today(offsetDays = 0): string {
  const now = new Date();
  now.setDate(now.getDate() + offsetDays);
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** "Dec 14" for a stored day. */
export function shortDay(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** "Sat, Nov 28 · 7:30 PM", or the day alone when it is all day. */
export function whenText(component: Pick<Component, "start" | "end" | "allDay">): string | undefined {
  if (!component.start) return undefined;
  const day = showDay(component.start.date);
  if (component.allDay) return component.end && component.end.date !== component.start.date ? `${day} to ${showDay(component.end.date)}` : day;
  return `${day} · ${showClock(component.start.time)}`;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Link";
  }
}

/** A hook for one write at a time, with what went wrong if it did. */
export function useAttempt() {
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

const Oops = ({ error }: { error?: string }) => (error ? <p className="text-sm text-red-700 dark:text-red-300">{error}</p> : null);

// ---------------------------------------------------------------------------
// The shared pieces
// ---------------------------------------------------------------------------

const BADGES = ["#1F4E79", "#2F6B4F", "#B4532A", "#1E7A8C", "#6B4E9B", "#8A5A2B", "#3F4A5A"];
const toneFor = (name: string) => {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return BADGES[hash % BADGES.length];
};

/** The small square that stands for where something comes from: the site's first letter, in a colour of its own. */
function SourceBadge({ url, name }: { url?: string; name?: string }) {
  const label = url ? hostOf(url) : name;
  if (!label) return null;
  return (
    <span aria-hidden className="grid size-4 shrink-0 place-items-center rounded-[4px] text-[10px] leading-none font-bold text-white" style={{ backgroundColor: toneFor(label) }}>
      {label[0].toUpperCase()}
    </span>
  );
}

/** A person as a round initial. */
function Face({ name, faded }: { name: string; faded?: boolean }) {
  return (
    <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full text-[10px] leading-none font-bold text-white ${faded ? "opacity-40" : ""}`} style={{ backgroundColor: toneFor(name) }}>
      {name.trim()[0]?.toUpperCase() ?? "?"}
    </span>
  );
}

/**
 * The picture of a thing; failing that the icon of the site it is from, set
 * small in the square; failing that a grey square with the kind's icon. A
 * picture that will not load steps down the same way.
 */
function Thumb({ image, site, icon: Glyph = ImageIcon, large }: { image?: string; site?: string; icon?: Icon; large?: boolean }) {
  const [broken, setBroken] = useState<string[]>([]);
  const size = large ? "aspect-[2/1] w-full" : "size-10";
  const picture = image && !broken.includes(image) ? image : undefined;
  const mark = !picture && site && !broken.includes(site) ? site : undefined;
  const shown = picture ?? mark;
  if (!shown) {
    return (
      <span aria-hidden className={`${size} grid shrink-0 place-items-center rounded-lg bg-foreground/[0.08] text-foreground/45`}>
        <Glyph size={17} />
      </span>
    );
  }
  return (
    <span aria-hidden className={`${size} grid shrink-0 place-items-center overflow-hidden rounded-lg bg-foreground/[0.08]`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- pictures come from any site, so they cannot go through the image optimiser */}
      <img
        src={shown}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setBroken((list) => [...list, shown])}
        className={picture ? "size-full object-cover" : "size-5 rounded-[3px] object-contain"}
      />
    </span>
  );
}

/** The dashed row that says Skippy is still looking. */
function Working({ label = "Skippy is looking" }: { label?: string }) {
  return (
    <div role="status" aria-label={label} className="flex items-center gap-2.5 rounded-[10px] border border-dashed border-foreground/20 p-2.5">
      <span aria-hidden className="size-2 shrink-0 animate-pulse rounded-full bg-tag-blue" />
      <span aria-hidden className="flex flex-1 flex-col gap-[7px]">
        <span className="h-[7px] w-[140px] rounded-sm bg-foreground/[0.08]" />
        <span className="h-[7px] w-[90px] rounded-sm bg-foreground/[0.05]" />
      </span>
    </div>
  );
}

/** Words set apart on grey: a draft, a reply, what was chosen. */
const Bubble = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-[10px] bg-background px-3 py-2.5 ${className}`}>{children}</div>
);

/**
 * What is known so far, cut to about a line until asked for. A draft to be
 * approved (`roomy`) shows a screenful first, since it has to be read.
 */
function Body({ text, plain, roomy }: { text: string; plain?: boolean; roomy?: boolean }) {
  const [all, setAll] = useState(false);
  const long = roomy ? text.length > 500 || text.split("\n").length > 8 : text.trim().length > 90 || text.trim().includes("\n");
  return (
    <div>
      <div className={long && !all ? `${roomy ? "max-h-40" : "max-h-6"} overflow-hidden` : undefined}>
        <MarkdownText text={text} className={`text-sm leading-6 ${plain ? "text-foreground" : "text-foreground/85"}`} />
      </div>
      {long ? (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={`mt-1 ${quiet}`}>
          {all ? "Show less" : "Show more"}
        </button>
      ) : null}
    </div>
  );
}

/** A box to tick. Drawn, not native, so a ticked line looks the same everywhere. */
function Tick({ done, onChange, label, disabled }: { done: boolean; onChange?: () => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      disabled={disabled || !onChange}
      onClick={onChange}
      className={`grid size-[18px] shrink-0 place-items-center rounded-[5px] border-[1.5px] ${done ? "border-foreground/15 bg-foreground/[0.08] text-foreground/50" : "border-foreground bg-card"} disabled:cursor-default`}
    >
      {done ? <Check aria-hidden size={11} weight="bold" /> : null}
    </button>
  );
}

// ---------------------------------------------------------------------------
// What a component is weighing
// ---------------------------------------------------------------------------

/** The first line of a candidate's details, for the line under its name. */
const gistOf = (text: string | undefined) =>
  text
    ?.split("\n")
    .find((line) => line.trim())
    ?.replace(/^[-*#>\s]+/, "")
    // The line is shown as plain words, so the Markdown marks come off.
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|`)/g, "")
    .trim();

function CandidateRow({ component, candidate, busy, onChoose, onRemove }: { component: Component; candidate: Candidate; busy: boolean; onChoose?: () => void; onRemove?: () => void }) {
  const [open, setOpen] = useState(false);
  const more = candidate.details && candidate.details.trim() !== gistOf(candidate.details);
  return (
    <li className={`rounded-[10px] py-2 pr-2.5 pl-2 ${candidate.chosen ? "bg-background" : "border border-line"}`}>
      <div className="flex items-center gap-2.5">
        <Thumb image={candidate.image} site={candidate.icon} icon={KINDS[component.kind].icon} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[0.8125rem] leading-[1.125rem] font-semibold">
            <SourceBadge url={candidate.url} />
            {candidate.url ? (
              <a href={candidate.url} target="_blank" rel="noreferrer" className="truncate underline-offset-2 hover:underline">
                {candidate.title}
              </a>
            ) : (
              <span className="truncate">{candidate.title}</span>
            )}
          </p>
          {candidate.details ? (
            <button type="button" onClick={() => setOpen(!open)} disabled={!more} aria-expanded={more ? open : undefined} className="block max-w-full truncate text-left text-[0.8125rem] leading-[1.125rem] text-muted disabled:cursor-text">
              {gistOf(candidate.details)}
            </button>
          ) : null}
        </div>
        {candidate.price !== undefined ? <span className="shrink-0 text-[0.9375rem] font-bold">{showMoney(candidate.price)}</span> : null}
        {onChoose ? (
          <button type="button" disabled={busy} onClick={onChoose} className={rowButton}>
            Choose
          </button>
        ) : null}
      </div>
      {open && more ? (
        <div className="mt-2 pl-[3.125rem]">
          <MarkdownText text={candidate.details!} className="text-sm leading-6 text-foreground/75" />
          {onRemove ? (
            <button type="button" disabled={busy} onClick={onRemove} className={`mt-1 ${quiet}`}>
              Not this one
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** What a component is weighing, a row each, with a button to choose it; once chosen, the one that won. */
function Candidates({ component }: { component: Component }) {
  const save = useMutation(api.viewer.saveComponent);
  const change = useMutation(api.viewer.saveCandidate);
  const { busy, error, attempt } = useAttempt();
  const chosen = component.candidates.find((candidate) => candidate.chosen);
  const open = component.state !== "done" && component.state !== "dropped";
  const shown = chosen ? [chosen] : component.candidates;
  if (shown.length === 0 && component.state !== "exploring") return null;
  return (
    <div className="space-y-2">
      <ul className="space-y-2">
        {shown.map((candidate) => (
          <CandidateRow
            key={candidate.id}
            component={component}
            candidate={candidate}
            busy={busy}
            onChoose={!chosen && open && component.state !== "exploring" ? () => attempt(() => save({ id: component.id, chosen: candidate.id })) : undefined}
            onRemove={!chosen && open ? () => attempt(() => change({ component: component.id, id: candidate.id, remove: true })) : undefined}
          />
        ))}
      </ul>
      {component.state === "exploring" ? <Working /> : null}
      {chosen && component.why ? <p className="text-sm text-foreground/85">{component.why}</p> : null}
      {chosen && open ? (
        <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, chosen: null }))} className={quiet}>
          Choose again
        </button>
      ) : null}
      <Oops error={error} />
    </div>
  );
}

/**
 * The question a component is asking. A choice is one press; anything else is
 * typed. The answer goes to the Thread's chat as the owner's next message, and
 * the question comes off the card.
 */
function Ask({ component }: { component: Component }) {
  const answer = useMutation(api.viewerChat.answerAsk);
  const [text, setText] = useState("");
  const { busy, error, attempt } = useAttempt();
  const send = (words: string) => attempt(() => answer({ id: component.id, answer: words }));
  const ask = component.ask!;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (text.trim() && (await send(text))) setText("");
  }

  return (
    <div className="space-y-2">
      {ask.question.trim() !== component.title.trim() ? <p className="text-sm font-semibold">{ask.question}</p> : null}
      <form onSubmit={submit}>
        <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Type an answer" aria-label={`Answer: ${ask.question}`} className={lineInput} />
      </form>
      {ask.choices.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {ask.choices.map((choice) => (
            <button key={choice} type="button" disabled={busy} onClick={() => send(choice)} className={actQuiet}>
              {choice}
            </button>
          ))}
        </div>
      ) : null}
      <Oops error={error} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// The kinds
// ---------------------------------------------------------------------------

type Save = ReturnType<typeof useMutation<typeof api.viewer.saveComponent>>;
type KindProps = { component: Component; save: Save; busy: boolean; attempt: (change: () => Promise<unknown>) => Promise<boolean>; onEdit: () => void };

const Quote = ({ text }: { text: string }) => <p className="text-sm text-foreground/80">“{text.replace(/^["“]|["”]$/g, "")}”</p>;

/** What was asked, shown while nothing else is known. */
function Asked({ component }: { component: Component }) {
  return component.request && component.request.trim() !== component.title.trim() ? <Quote text={component.request} /> : null;
}

function Purchase({ component, save, busy, attempt }: KindProps) {
  const [spent, setSpent] = useState<string>();
  const chosen = component.candidates.find((candidate) => candidate.chosen);
  const link = chosen?.url ?? component.url;

  async function settle(event: FormEvent) {
    event.preventDefault();
    const amount = spent?.trim() ? Number(spent) : undefined;
    if (amount !== undefined && !Number.isFinite(amount)) return;
    if (await attempt(() => save({ id: component.id, state: "done", ...(amount !== undefined ? { spent: amount } : {}) }))) setSpent(undefined);
  }

  return (
    <>
      {component.state === "request" ? <Asked component={component} /> : null}
      {component.body && component.state !== "request" ? <Body text={component.body} /> : null}
      <Candidates component={component} />
      {component.state === "committed" ? (
        spent !== undefined ? (
          <form onSubmit={settle} className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-2">
              What it cost
              <input value={spent} onChange={(event) => setSpent(event.target.value)} inputMode="decimal" autoFocus className={`w-28 ${field}`} />
            </label>
            <button type="submit" disabled={busy} className={act}>
              Bought
            </button>
            <button type="button" onClick={() => setSpent(undefined)} className={actQuiet}>
              Cancel
            </button>
          </form>
        ) : (
          <div className="flex gap-2">
            {link ? (
              <a href={link} target="_blank" rel="noreferrer" className={act}>
                Buy <ArrowSquareOut aria-hidden size={12} weight="bold" />
              </a>
            ) : null}
            <button type="button" disabled={busy} onClick={() => setSpent(component.planned !== undefined ? String(component.planned) : "")} className={link ? actQuiet : act}>
              Bought
            </button>
          </div>
        )
      ) : null}
      {component.state === "done" && component.spent !== undefined ? (
        <p className={fine}>
          {showMoney(component.spent)} spent{component.doneAt ? ` · ${shortDay(component.doneAt.date)}` : ""}
        </p>
      ) : null}
    </>
  );
}

/** The day as a small tile: the month over the date. */
function DayTile({ date }: { date: string }) {
  const day = new Date(`${date}T12:00:00`);
  return (
    <span className="grid w-10 shrink-0 justify-items-center rounded-lg border border-line py-1 leading-none">
      <span className="text-[9px] font-bold tracking-wide text-muted uppercase">{day.toLocaleDateString(undefined, { month: "short" })}</span>
      <span className="mt-0.5 text-[0.9375rem] font-bold">{day.getDate()}</span>
    </span>
  );
}

function Event({ component, save, busy, attempt }: KindProps) {
  const chosen = component.candidates.find((candidate) => candidate.chosen);
  const link = chosen?.url ?? component.url;
  const set = (component.state === "committed" || component.state === "done") && component.start;
  return (
    <>
      {component.state === "request" ? <Asked component={component} /> : null}
      {set ? (
        <div className="flex items-center gap-2.5">
          <DayTile date={component.start!.date} />
          <div className="min-w-0 text-[0.8125rem] leading-[1.125rem]">
            {chosen ? <p className="font-semibold">{chosen.title}</p> : null}
            <p className="flex flex-wrap items-center gap-x-2 text-muted">
              <span className="inline-flex items-center gap-1">
                <Clock aria-hidden size={13} />
                {whenText(component)}
              </span>
              {component.location ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin aria-hidden size={13} />
                  <PlaceLink location={component.location} />
                </span>
              ) : null}
            </p>
          </div>
        </div>
      ) : (
        <>
          {component.start || component.location ? (
            <p className="flex flex-wrap gap-x-2 text-sm text-muted">
              {whenText(component)}
              {component.location ? <PlaceLink location={component.location} /> : null}
            </p>
          ) : null}
          <Candidates component={component} />
        </>
      )}
      {component.body && component.state !== "request" ? <Body text={component.body} /> : null}
      {component.state === "committed" && link ? (
        <div className="flex gap-2">
          <a href={link} target="_blank" rel="noreferrer" className={set ? actQuiet : act}>
            <span className="inline-flex items-center gap-1">
              {set ? "Booking" : "Book"} <ArrowSquareOut aria-hidden size={12} weight="bold" />
            </span>
          </a>
        </div>
      ) : null}
      {component.state !== "committed" && component.state !== "done" && component.state !== "dropped" && component.start && (chosen || component.candidates.length === 0) ? (
        <div>
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "committed" }))} className={act}>
            Booked
          </button>
        </div>
      ) : null}
    </>
  );
}

function Decision({ component }: KindProps) {
  return (
    <>
      {component.state === "request" ? <Asked component={component} /> : null}
      {component.body && component.state !== "request" ? <Body text={component.body} /> : null}
      <Candidates component={component} />
    </>
  );
}

function QuestionCard({ component, save, busy, attempt }: KindProps) {
  return (
    <>
      {component.state === "request" && !component.ask && !component.answered ? <Asked component={component} /> : null}
      {component.state === "exploring" && component.candidates.length === 0 ? <Working /> : null}
      {component.body ? <Body text={component.body} plain /> : null}
      <Candidates component={component} />
      {component.url ? (
        <a href={component.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg border border-line px-2 py-1.5 text-[0.8125rem] font-semibold underline-offset-2 hover:underline">
          <SourceBadge url={component.url} />
          {hostOf(component.url)}
        </a>
      ) : null}
      {component.state === "proposed" && component.candidates.length === 0 && !component.ask ? (
        <div>
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "done" }))} className={act}>
            That answers it
          </button>
        </div>
      ) : null}
    </>
  );
}

function Message({ component, save, busy, attempt, onEdit }: KindProps) {
  const drafted = component.body && component.state !== "request";
  return (
    <>
      {component.state === "request" ? <Asked component={component} /> : null}
      {component.state === "exploring" && !component.body ? <Working label="Skippy is drafting" /> : null}
      {drafted ? (
        <Bubble>
          {component.who ? (
            <p className="mb-1.5 flex items-center gap-1.5 text-[0.8125rem] font-semibold">
              <Face name={component.who} />
              To {component.who}
            </p>
          ) : null}
          <Body text={component.body!} />
        </Bubble>
      ) : null}
      {component.reply ? (
        <div className="flex justify-end">
          <Bubble className="max-w-[85%] text-sm">{component.reply}</Bubble>
        </div>
      ) : null}
      {component.state === "proposed" ? (
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "committed" }))} className={act}>
            Approve
          </button>
          <button type="button" onClick={onEdit} className={actQuiet}>
            Edit
          </button>
        </div>
      ) : null}
      {component.state === "committed" ? (
        <div>
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "done" }))} className={act}>
            Mark sent
          </button>
        </div>
      ) : null}
      {component.state === "done" && component.doneAt ? (
        <p className={`flex items-center gap-1 ${fine}`}>
          <Clock aria-hidden size={13} />
          Sent {showTime(component.doneAt.at)}
        </p>
      ) : null}
    </>
  );
}

function FollowUp({ component, save, busy, attempt }: KindProps) {
  const due = component.start && component.start.date <= today();
  const live = component.state !== "done" && component.state !== "dropped";
  return (
    <>
      {component.who || component.start || component.nudgedAt ? (
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.8125rem] text-muted">
          {component.who ? (
            <span className="inline-flex items-center gap-1.5">
              <Face name={component.who} />
              {component.who}
            </span>
          ) : null}
          {component.nudgedAt && live ? <span>Nudged {shortDay(component.nudgedAt.date)}</span> : null}
          {component.start && live ? (
            <span className={`inline-flex items-center gap-1 ${due ? "text-red-700 dark:text-red-300" : ""}`}>
              <Clock aria-hidden size={13} />
              Check back {shortDay(component.start.date)}
            </span>
          ) : null}
          {component.state === "done" ? <span>Heard back{component.doneAt ? ` ${shortDay(component.doneAt.date)}` : ""}</span> : null}
        </p>
      ) : null}
      {component.body ? <Body text={component.body} /> : null}
      {component.reply ? <Bubble className="text-sm">{component.reply}</Bubble> : null}
      {live && (due || component.state === "proposed") ? (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => attempt(() => save({ id: component.id, nudged: true, state: "committed", startAt: today(3) }))}
            className={act}
          >
            Nudge
          </button>
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "done" }))} className={actQuiet}>
            Got it
          </button>
        </div>
      ) : null}
    </>
  );
}

function DocumentCard({ component, save, busy, attempt, onEdit }: KindProps) {
  const done = component.state === "done" || component.state === "committed";
  return (
    <>
      {component.state === "request" ? <Asked component={component} /> : null}
      {component.state === "exploring" && !component.body ? <Working label="Skippy is drafting" /> : null}
      {component.body && component.state !== "request" ? (
        done ? (
          <details>
            <summary className="flex cursor-pointer list-none items-center gap-2.5">
              <Thumb icon={FileText} />
              <span className="min-w-0 text-[0.8125rem] leading-[1.125rem]">
                <span className="block font-semibold">{component.title}</span>
                <span className="text-muted">
                  {stateWord(component)}
                  {component.doneAt ? ` · ${shortDay(component.doneAt.date)}` : ""}
                </span>
              </span>
            </summary>
            <Bubble className="mt-2">
              <Body text={component.body} roomy />
            </Bubble>
          </details>
        ) : (
          <Bubble>
            <Body text={component.body} roomy />
          </Bubble>
        )
      ) : null}
      {component.url ? (
        <a href={component.url} target="_blank" rel="noreferrer" className={quiet}>
          {hostOf(component.url)}
        </a>
      ) : null}
      {component.state === "proposed" ? (
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "done" }))} className={act}>
            Approve
          </button>
          <button type="button" onClick={onEdit} className={actQuiet}>
            Edit
          </button>
        </div>
      ) : null}
    </>
  );
}

function Spec({ component, save, busy, attempt }: KindProps) {
  const [value, setValue] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (value.trim() && (await attempt(() => save({ id: component.id, value, state: "done" })))) setValue("");
  }
  return (
    <>
      {component.state === "exploring" ? <Working label="Skippy is looking it up" /> : null}
      {component.state === "request" || component.state === "proposed" ? (
        <form onSubmit={submit}>
          <input value={value} onChange={(event) => setValue(event.target.value)} disabled={busy} placeholder={component.request ?? "The value, with its unit"} aria-label={component.title} className={lineInput} />
        </form>
      ) : null}
      {component.body ? <Body text={component.body} /> : null}
    </>
  );
}

function Reference({ component }: KindProps) {
  const cost = component.spent ?? component.planned;
  return (
    <>
      {component.image ? <Thumb image={component.image} large /> : null}
      {component.url || cost !== undefined ? (
        <div className="flex items-center gap-2.5">
          {component.image ? null : <Thumb icon={cost !== undefined ? Receipt : component.url ? Paperclip : FileText} />}
          <div className="min-w-0 flex-1 text-[0.8125rem] leading-[1.125rem]">
            {component.url ? (
              <a href={component.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 font-semibold underline-offset-2 hover:underline">
                <SourceBadge url={component.url} />
                <span className="truncate">{hostOf(component.url)}</span>
              </a>
            ) : null}
            {component.who ? (
              <span className="flex items-center gap-1.5 text-muted">
                <SourceBadge name={component.who} />
                {component.who}
              </span>
            ) : null}
          </div>
          {cost !== undefined ? <span className="shrink-0 text-[0.9375rem] font-bold">{showMoney(cost)}</span> : null}
        </div>
      ) : null}
      {component.body ? <Body text={component.body} /> : null}
    </>
  );
}

function Place({ component }: KindProps) {
  const chosen = component.candidates.find((candidate) => candidate.chosen);
  const where = component.location ?? (component.state === "done" ? chosen?.title : undefined);
  return (
    <>
      {component.state === "request" ? <Asked component={component} /> : null}
      {component.state === "done" && (component.image ?? chosen?.image) ? <Thumb image={component.image ?? chosen?.image} large /> : null}
      <Candidates component={component} />
      {where ? (
        <p className="flex items-center gap-1 text-[0.8125rem] text-muted">
          <MapPin aria-hidden size={13} />
          <PlaceLink location={where} className="underline underline-offset-2" />
        </p>
      ) : null}
      {component.body && component.state !== "request" ? <Body text={component.body} /> : null}
    </>
  );
}

/** The last seven days of a habit as dots, oldest first; the last is today. */
function Streak({ marks }: { marks: string[] }) {
  const done = new Set(marks);
  const days = Array.from({ length: 7 }, (_, index) => today(index - 6));
  return (
    <span className="flex gap-1" role="img" aria-label={`Done ${days.filter((day) => done.has(day)).length} of the last 7 days`}>
      {days.map((day) => (
        <span key={day} className={`size-[7px] rounded-full ${done.has(day) ? "bg-foreground" : "border border-foreground/60"}`} />
      ))}
    </span>
  );
}

/** Ticks a habit off for today, or takes the tick back. */
function useHabit(component: Component, save: Save, attempt: KindProps["attempt"]) {
  const day = today();
  const done = component.marks.includes(day);
  const paused = component.pausedUntil !== undefined && component.pausedUntil > day;
  const toggle = () =>
    attempt(() => save({ id: component.id, marks: done ? component.marks.filter((mark) => mark !== day) : [...component.marks, day], ...(component.state === "request" ? { state: "committed" as const } : {}) }));
  return { done, paused, toggle };
}

function Habit({ component, save, busy, attempt }: KindProps) {
  const { paused } = useHabit(component, save, attempt);
  const live = component.state !== "done" && component.state !== "dropped";
  return (
    <>
      {paused ? <p className={fine}>Paused till {shortDay(component.pausedUntil!)}</p> : <div className="pl-[38px]"><Streak marks={component.marks} /></div>}
      {component.repeats ? <p className={fine}>{component.repeats}</p> : null}
      {component.body ? <Body text={component.body} /> : null}
      {live ? (
        <div>
          <button
            type="button"
            disabled={busy}
            onClick={() => attempt(() => save({ id: component.id, pausedUntil: paused ? null : today(14) }))}
            className={quiet}
          >
            {paused ? "Start again" : "Pause for two weeks"}
          </button>
        </div>
      ) : null}
    </>
  );
}

function Bill({ component, save, busy, attempt }: KindProps) {
  const paid = component.state === "done";
  const amount = component.spent ?? component.planned;
  const overdue = !paid && component.start !== undefined && component.start.date < today();
  const due = !paid && component.state !== "dropped" && (component.state === "proposed" || (component.start !== undefined && component.start.date <= today(7)));
  const payee = component.who ?? (component.url ? hostOf(component.url) : undefined);
  return (
    <>
      <div className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 ${paid ? "bg-background" : "border border-line"}`}>
        <div className="min-w-0 flex-1 text-[0.8125rem] leading-[1.125rem]">
          {payee ? (
            <p className="flex items-center gap-1.5 font-semibold">
              <SourceBadge name={payee} />
              {payee}
            </p>
          ) : null}
          {paid ? (
            <p className="text-muted">Paid{component.doneAt ? ` ${shortDay(component.doneAt.date)}` : ""}</p>
          ) : component.start ? (
            <p className={overdue ? "text-red-700 dark:text-red-300" : "text-muted"}>
              {overdue ? "Was due" : "Due"} {shortDay(component.start.date)}
            </p>
          ) : null}
          {component.repeats ? (
            <p className="flex items-center gap-1 text-muted">
              <ArrowsClockwise aria-hidden size={12} />
              {component.repeats}
            </p>
          ) : null}
        </div>
        {amount !== undefined ? <span className="shrink-0 text-[0.9375rem] font-bold">{showMoney(amount)}</span> : null}
      </div>
      {component.body ? <Body text={component.body} /> : null}
      {due ? (
        <div className="flex gap-2">
          {component.url ? (
            <a href={component.url} target="_blank" rel="noreferrer" className={act}>
              Pay <ArrowSquareOut aria-hidden size={12} weight="bold" />
            </a>
          ) : null}
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "done", ...(amount !== undefined ? { spent: amount } : {}) }))} className={component.url ? actQuiet : act}>
            Paid
          </button>
        </div>
      ) : null}
    </>
  );
}

/** A metric's readings as one line, oldest to newest. */
function Trend({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const points = values.map((value, index) => `${((index / (values.length - 1)) * 100).toFixed(1)},${(28 - ((value - low) / span) * 24).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden className="h-8 w-28 shrink-0">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

const asLines = (items: Item[]) => items.map((item) => ({ id: item.id, text: item.text, ...(item.done ? { done: true } : {}), ...(item.value !== undefined ? { value: item.value } : {}), ...(item.stage ? { stage: item.stage } : {}) }));

function Metric({ component, save, busy, attempt }: KindProps) {
  const [entry, setEntry] = useState("");
  const readings = component.items.filter((item) => item.value !== undefined);
  const latest = readings.at(-1);
  const live = component.state !== "done" && component.state !== "dropped";

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(entry.replace(/[^0-9.+-]/g, ""));
    if (!entry.trim() || !Number.isFinite(value)) return;
    const added = await attempt(() => save({ id: component.id, items: [...asLines(component.items), { text: entry.trim(), value }], ...(component.state === "request" || component.state === "proposed" ? { state: "committed" as const } : {}) }));
    if (added) setEntry("");
  }

  return (
    <>
      {latest ? (
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xl leading-7 font-bold">
              {latest.value}
              {component.value ? ` ${component.value}` : ""}
            </p>
            {latest.at ? <p className={fine}>{latest.at.date === today() ? "Today" : shortDay(latest.at.date)}</p> : null}
          </div>
          <Trend values={readings.slice(-30).map((item) => item.value!)} />
        </div>
      ) : null}
      {component.body ? <Body text={component.body} /> : null}
      {live ? (
        <form onSubmit={submit}>
          <input value={entry} onChange={(event) => setEntry(event.target.value)} disabled={busy} inputMode="decimal" placeholder={latest ? "Log today" : "Today's number"} aria-label={`Log ${component.title}`} className={lineInput} />
        </form>
      ) : null}
    </>
  );
}

function Idea({ component, save, busy, attempt }: KindProps) {
  const thread = useThreadSlug();
  async function become() {
    await attempt(async () => {
      await save({ thread, kind: "purchase", title: component.title, ...(component.body ? { request: component.body.slice(0, 2000) } : {}) });
      await save({ id: component.id, state: "done" });
    });
  }
  return (
    <>
      {component.body ? <Body text={component.body} /> : <Asked component={component} />}
      {component.state === "proposed" ? (
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={become} className={act}>
            Make it a purchase
          </button>
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "request" }))} className={actQuiet}>
            Not yet
          </button>
        </div>
      ) : null}
    </>
  );
}

/** One more line, typed at the foot of a list. */
function AddLine({ placeholder, busy, onAdd }: { placeholder: string; busy: boolean; onAdd: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (text.trim() && (await onAdd(text.trim()))) setText("");
  }
  return (
    <form onSubmit={submit}>
      <input value={text} onChange={(event) => setText(event.target.value)} disabled={busy} placeholder={placeholder} aria-label={placeholder} className={lineInput} />
    </form>
  );
}

function Checklist({ component, save, busy, attempt }: KindProps) {
  const live = component.state !== "dropped";
  const write = (items: ReturnType<typeof asLines>) => {
    const all = items.length > 0 && items.every((item) => item.done);
    const some = items.some((item) => item.done);
    return attempt(() => save({ id: component.id, items, state: all ? "done" : some ? "committed" : "request" }));
  };
  return (
    <>
      {component.items.length === 0 ? <Asked component={component} /> : null}
      <ul className="space-y-1.5">
        {component.items.map((item) => (
          <li key={item.id} className="flex items-start gap-2 text-[0.8125rem] leading-[1.125rem]">
            <Tick done={!!item.done} label={item.text} disabled={busy || !live} onChange={() => write(asLines(component.items).map((line) => (line.id === item.id ? { ...line, done: !item.done } : line)))} />
            <span className={item.done ? "text-muted line-through" : "font-medium"}>{item.text}</span>
          </li>
        ))}
      </ul>
      {live ? <AddLine placeholder="Add a line" busy={busy} onAdd={(text) => write([...asLines(component.items), { text } as never])} /> : null}
    </>
  );
}

function Procedure({ component, save, busy, attempt, onEdit }: KindProps) {
  const running = component.state === "exploring";
  const next = component.items.find((item) => !item.done);
  const tick = (id: string) => attempt(() => save({ id: component.id, items: asLines(component.items).map((line) => (line.id === id ? { ...line, done: !line.done } : line)) }));
  const clear = (state: ComponentState) => attempt(() => save({ id: component.id, state, items: asLines(component.items).map((line) => ({ ...line, done: false })) }));
  return (
    <>
      {component.items.length === 0 ? <Asked component={component} /> : null}
      <ol className="divide-y divide-line">
        {component.items.map((item, index) => (
          <li key={item.id} className="flex items-start gap-2 py-1.5 text-[0.8125rem] leading-[1.125rem]">
            {running && (item.done || item.id === next?.id) ? (
              <Tick done={!!item.done} label={item.text} disabled={busy} onChange={() => tick(item.id)} />
            ) : (
              <span aria-hidden className="grid size-[18px] shrink-0 place-items-center rounded-full border border-foreground/30 text-[10px] font-semibold text-muted">
                {index + 1}
              </span>
            )}
            <span className={item.done && running ? "text-muted line-through" : running && item.id === next?.id ? "font-semibold" : running ? "text-muted" : ""}>{item.text}</span>
          </li>
        ))}
      </ol>
      {component.body ? <Body text={component.body} /> : null}
      {component.state === "proposed" ? (
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "committed" }))} className={act}>
            Approve
          </button>
          <button type="button" onClick={onEdit} className={actQuiet}>
            Edit
          </button>
        </div>
      ) : null}
      {component.state === "committed" && component.items.length > 0 ? (
        <div>
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "exploring" }))} className={actQuiet}>
            Start a run
          </button>
        </div>
      ) : null}
      {running ? (
        <div>
          <button type="button" disabled={busy} onClick={() => clear("committed")} className={next ? actQuiet : act}>
            {next ? "Stop the run" : "Finish the run"}
          </button>
        </div>
      ) : null}
    </>
  );
}

function Pipeline({ component, save, busy, attempt }: KindProps) {
  const stages = component.stages.length > 0 ? component.stages : ["To do", "Doing", "Done"];
  const stageOf = (item: Item) => (item.stage && stages.includes(item.stage) ? item.stage : stages[0]);
  const live = component.state !== "dropped";
  const write = (items: ReturnType<typeof asLines>) => {
    const through = items.length > 0 && items.every((item) => (item.stage ?? stages[0]) === stages.at(-1));
    return attempt(() => save({ id: component.id, items, ...(component.stages.length === 0 ? { stages } : {}), state: through ? "done" : items.length > 0 ? "committed" : "request" }));
  };
  const move = (item: Item) => {
    const at = stages.indexOf(stageOf(item));
    const to = stages[(at + 1) % stages.length];
    return write(asLines(component.items).map((line) => (line.id === item.id ? { ...line, stage: to } : line)));
  };
  return (
    <>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
        {stages.map((stage, index) => {
          const here = component.items.filter((item) => stageOf(item) === stage);
          return (
            <div key={stage} className="min-w-0">
              <p className="mb-1 truncate text-[10px] text-muted">{stage}</p>
              <ul className="space-y-1.5">
                {here.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={busy || !live}
                      onClick={() => move(item)}
                      title={index < stages.length - 1 ? `Move to ${stages[index + 1]}` : `Back to ${stages[0]}`}
                      className="w-full truncate rounded-md bg-background px-2 py-1.5 text-left text-xs font-semibold hover:bg-foreground/[0.08]"
                    >
                      {item.text}
                    </button>
                  </li>
                ))}
                {here.length === 0 ? <li aria-hidden className="h-7 rounded-md border border-line" /> : null}
              </ul>
            </div>
          );
        })}
      </div>
      {component.body ? <Body text={component.body} /> : null}
      {live ? <AddLine placeholder={`Add to ${stages[0]}`} busy={busy} onAdd={(text) => write([...asLines(component.items), { text, stage: stages[0] } as never])} /> : null}
    </>
  );
}

function Log({ component, save, busy, attempt }: KindProps) {
  const entries = [...component.items].reverse();
  return (
    <>
      {component.state !== "dropped" ? (
        <AddLine placeholder="Add an entry" busy={busy} onAdd={(text) => attempt(() => save({ id: component.id, items: [...asLines(component.items), { text } as never] }))} />
      ) : null}
      {entries.length > 0 ? (
        <ul className="divide-y divide-line">
          {entries.map((item) => (
            <li key={item.id} className="flex gap-3 py-2 text-[0.8125rem] leading-[1.125rem]">
              <span className="w-12 shrink-0 text-muted">{item.at ? shortDay(item.at.date) : ""}</span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap">{item.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {component.body ? <Body text={component.body} /> : null}
    </>
  );
}

function Plain({ component }: KindProps) {
  return (
    <>
      {component.state === "request" ? <Asked component={component} /> : null}
      {component.state === "exploring" && !component.body && component.candidates.length === 0 ? <Working /> : null}
      {component.body ? <Body text={component.body} plain={component.kind === "note"} /> : null}
      <Candidates component={component} />
    </>
  );
}

// ---------------------------------------------------------------------------
// The kinds that hold others
// ---------------------------------------------------------------------------

/** What a part says for itself at the end of its row. */
function PartMark({ part }: { part: Component }) {
  if (part.state === "dropped") return null;
  if (part.waiting) return <span className={rowButton}>{part.ask ? "Answer" : part.candidates.length > 0 ? "Choose" : "Look"}</span>;
  if (part.state === "done" && !still(part)) return <Check aria-hidden size={14} weight="bold" className="text-green-700 dark:text-green-400" />;
  if (part.state === "exploring") return <span aria-hidden className="size-2 rounded-full bg-tag-blue" />;
  return null;
}

/** The parts of a group, a row each. A row opens the part's own card under it. */
function Parts({ parts, render, row }: { parts: Component[]; render: (part: Component) => ReactNode; row?: (part: Component) => ReactNode }) {
  // The part that waits on the owner starts open, so its question is in front of them.
  const [open, setOpen] = useState<string | undefined>(() => parts.find((part) => part.waiting)?.id);
  if (parts.length === 0) return null;
  return (
    <ul className="divide-y divide-line">
      {parts.map((part) => {
        const Glyph = KINDS[part.kind].icon;
        const dim = part.state === "dropped" || settled(part);
        return (
          <li key={part.id} id={`component-${part.id}`} className="scroll-mt-24">
            <div onClick={() => setOpen(open === part.id ? undefined : part.id)} className="flex w-full cursor-pointer items-center gap-2.5 py-2 text-[0.8125rem] leading-[1.125rem]">
              {row?.(part) ?? (
                <>
                  <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full bg-foreground/[0.06] ${dim ? "opacity-50" : ""}`}>
                    <Glyph size={13} />
                  </span>
                  <span className={`min-w-0 flex-1 truncate ${dim ? "text-muted" : "font-semibold"} ${part.state === "dropped" ? "line-through" : ""}`}>{part.title}</span>
                  <PartMark part={part} />
                </>
              )}
              <button type="button" aria-expanded={open === part.id} aria-label={`${open === part.id ? "Close" : "Open"} ${part.title}`} className="grid size-5 shrink-0 place-items-center rounded-full text-muted hover:text-foreground">
                <CaretRight aria-hidden size={12} className={`transition-transform ${open === part.id ? "rotate-90" : ""}`} />
              </button>
            </div>
            {open === part.id ? <div className="pb-3">{render(part)}</div> : null}
          </li>
        );
      })}
    </ul>
  );
}

function PersonRow({ part }: { part: Component }) {
  const out = part.state === "dropped";
  return (
    <>
      <Face name={part.title} faded={out} />
      <span className={`min-w-0 flex-1 truncate ${out ? "text-muted line-through" : "font-semibold"}`}>
        {part.title}
        {part.who ? <span className="ml-2 font-normal text-muted">{part.who}</span> : null}
      </span>
      {part.state === "done" ? <Check aria-hidden size={14} weight="bold" className="text-green-700 dark:text-green-400" /> : null}
      {part.state === "committed" ? <span className={fine}>Invited</span> : null}
      {part.state === "request" || part.state === "exploring" || part.state === "proposed" ? <span className={fine}>Not asked yet</span> : null}
    </>
  );
}

function Person({ component, save, busy, attempt }: KindProps) {
  const live = component.state !== "done" && component.state !== "dropped";
  return (
    <>
      {component.who ? <p className={fine}>{component.who}</p> : null}
      {component.body ? <Body text={component.body} /> : null}
      {live ? (
        <div className="flex flex-wrap gap-2">
          {component.state !== "committed" ? (
            <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "committed" }))} className={act}>
              Invited
            </button>
          ) : null}
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "done" }))} className={component.state === "committed" ? act : actQuiet}>
            Coming
          </button>
          <button type="button" disabled={busy} onClick={() => attempt(() => save({ id: component.id, state: "dropped" }))} className={actQuiet}>
            Not coming
          </button>
        </div>
      ) : null}
    </>
  );
}

function PartIcon({ part }: { part: Component }) {
  const Glyph = KINDS[part.kind].icon;
  return <Glyph aria-hidden size={15} className="shrink-0 text-foreground/55" />;
}

function PartRow({ part }: { part: Component }) {
  const chosen = part.candidates.find((candidate) => candidate.chosen);
  const cost = part.spent ?? part.planned;
  const detail = chosen?.title ?? gistOf(part.body);
  const dim = part.state === "done" || part.state === "dropped";
  return (
    <>
      {chosen?.url || part.url ? <SourceBadge url={chosen?.url ?? part.url} /> : <PartIcon part={part} />}
      <span className="min-w-0 flex-1">
        <span className={`block truncate ${dim ? "text-muted" : "font-semibold"} ${part.state === "dropped" ? "line-through" : ""}`}>{part.title}</span>
        {detail && !dim ? <span className="block truncate text-muted">{detail}</span> : null}
      </span>
      {part.waiting ? <PartMark part={part} /> : part.value ? <span className="shrink-0 font-bold">{part.value}</span> : cost !== undefined ? <span className={`shrink-0 ${dim ? "text-muted" : "font-bold"}`}>{showMoney(cost)}</span> : part.state === "exploring" ? <PartMark part={part} /> : null}
    </>
  );
}

function HabitRow({ part }: { part: Component }) {
  const save = useMutation(api.viewer.saveComponent);
  const { busy, attempt } = useAttempt();
  const { done, toggle } = useHabit(part, save, attempt);
  return (
    <>
      <span
        onClick={(event) => {
          event.stopPropagation();
        }}
        className="grid"
      >
        <Tick done={done} label={`${part.title}, today`} disabled={busy} onChange={toggle} />
      </span>
      <span className={`min-w-0 flex-1 truncate ${done ? "text-muted line-through" : "font-semibold"}`}>{part.title}</span>
    </>
  );
}

/** What a holder shows of its parts, by its kind. */
function Holder({ component, parts, render }: { component: Component; parts: Component[]; render: (part: Component) => ReactNode }) {
  const counted = parts.filter((part) => part.state !== "dropped");
  if (component.kind === "roster") return <Parts parts={parts} render={render} row={(part) => (part.kind === "person" ? <PersonRow part={part} /> : undefined)} />;
  if (component.kind === "routine") {
    return component.pausedUntil && component.pausedUntil > today() ? (
      <p className={fine}>Paused till {shortDay(component.pausedUntil)}</p>
    ) : (
      <Parts parts={parts} render={render} row={(part) => (part.kind === "habit" ? <HabitRow part={part} /> : undefined)} />
    );
  }
  if (component.kind === "parts_list") {
    const total = counted.reduce((sum, part) => sum + (part.spent ?? part.planned ?? 0), 0);
    return (
      <>
        <Parts parts={parts} render={render} row={(part) => <PartRow part={part} />} />
        {total > 0 ? (
          <p className="flex justify-between border-t border-line pt-2 text-[0.8125rem] font-semibold">
            <span>Total</span>
            <span>{showMoney(total)}</span>
          </p>
        ) : null}
      </>
    );
  }
  if (component.kind === "board") {
    const pictures = counted.filter((part) => part.image);
    const rest = parts.filter((part) => !part.image);
    return (
      <>
        {pictures.length > 0 ? (
          <ul className="grid grid-cols-3 gap-1.5">
            {pictures.map((part) => (
              <li key={part.id}>
                <a href={part.url ?? part.image} target="_blank" rel="noreferrer" title={part.title}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- pictures come from any site */}
                  <img src={part.image} alt={part.title} className="aspect-[4/3] w-full rounded-md bg-foreground/[0.08] object-cover" />
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        <Parts
          parts={rest}
          render={render}
          row={(part) => (
            <>
              <SourceBadge url={part.url} name={part.url ? undefined : part.title} />
              <span className="min-w-0 flex-1 truncate font-semibold">{part.title}</span>
              {part.url ? <span className="shrink-0 text-muted">{hostOf(part.url)}</span> : null}
            </>
          )}
        />
      </>
    );
  }
  return <Parts parts={parts} render={render} />;
}

// ---------------------------------------------------------------------------
// The card
// ---------------------------------------------------------------------------

const BODIES: Partial<Record<ComponentKind, (props: KindProps) => ReactNode>> = {
  purchase: Purchase,
  event: Event,
  decision: Decision,
  question: QuestionCard,
  message: Message,
  follow_up: FollowUp,
  document: DocumentCard,
  spec: Spec,
  reference: Reference,
  person: Person,
  place: Place,
  habit: Habit,
  bill: Bill,
  metric: Metric,
  idea: Idea,
  checklist: Checklist,
  procedure: Procedure,
  pipeline: Pipeline,
  log: Log,
};

/** What a card says at the end of its title line, when the body would not say it. */
function HeadNote({ component }: { component: Component }) {
  if (component.kind === "spec" && component.value) return <span className="shrink-0 text-[0.9375rem] font-bold">{component.value}</span>;
  if (component.state === "exploring" && !holds(component)) return <span className={fine}>{stateWord(component)}</span>;
  return null;
}

export function ComponentCard({
  component,
  parts = [],
  group,
  folded,
  nested,
  pointed,
  onAbout,
}: {
  component: Component;
  /** What sits under it, when it is a kind that holds others. */
  parts?: Component[];
  group?: string;
  folded?: boolean;
  /** Drawn inside its holder's card: no frame of its own. */
  nested?: boolean;
  pointed: boolean;
  onAbout: (id: string | undefined) => void;
}) {
  const save = useMutation(api.viewer.saveComponent);
  const { busy, error, attempt } = useAttempt();
  const [open, setOpen] = useState(!folded);
  const [editing, setEditing] = useState(false);
  const [more, setMore] = useState(false);
  const dropped = component.state === "dropped";
  const done = component.state === "done" && !still(component);
  const Glyph = done ? Check : KINDS[component.kind].icon;
  const habit = component.kind === "habit" && !dropped && component.state !== "done";
  const { done: ticked, paused, toggle } = useHabit(component, save, attempt);
  const chosen = component.candidates.find((candidate) => candidate.chosen);
  // Folded, the line says the one thing that settles it: what was chosen, its value, or when.
  const gist = (component.kind === "spec" ? undefined : component.value) ?? chosen?.title ?? whenText(component) ?? (component.spent !== undefined ? showMoney(component.spent) : undefined);
  const Kind = BODIES[component.kind] ?? Plain;
  const props: KindProps = { component, save, busy, attempt, onEdit: () => setEditing(true) };
  const frame = nested
    ? "rounded-[10px] bg-background/60 p-3"
    : `scroll-mt-24 rounded-xl border p-4 ${dropped ? "border-dashed border-foreground/20" : `bg-card ${component.waiting || parts.some((part) => part.waiting) ? "border-orange-400/70" : pointed ? "border-foreground/40" : "border-line"}`}`;

  return (
    <div id={nested ? undefined : `component-${component.id}`} className={frame}>
      <div className="flex items-center gap-2.5">
        {habit ? (
          <span className="grid size-7 shrink-0 place-items-center">
            <Tick done={ticked} label={`${component.title}, today`} disabled={busy || paused} onChange={toggle} />
          </span>
        ) : (
          <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full bg-foreground/[0.06] ${dropped ? "opacity-50" : ""}`}>
            <Glyph size={15} weight={done ? "bold" : "regular"} />
          </span>
        )}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={`min-w-0 flex-1 text-left text-[0.9375rem] leading-5 font-semibold ${dropped ? "text-muted line-through" : ""} ${habit && ticked ? "text-muted" : ""}`}>
          {component.title}
          {!open && gist ? <span className="font-normal text-muted"> · {gist}</span> : null}
        </button>
        {group ? <span className={fine}>{group}</span> : null}
        <HeadNote component={component} />
        <button type="button" onClick={() => { setOpen(true); setMore(!more); }} aria-expanded={more} aria-label={`More for ${component.title}`} className="grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-foreground/[0.06] hover:text-foreground">
          <DotsThree aria-hidden size={18} weight="bold" />
        </button>
      </div>
      {open ? (
        <div className="mt-3 flex flex-col gap-3 empty:hidden">
          {editing ? (
            <EditComponent component={component} onDone={() => setEditing(false)} />
          ) : (
            <>
              {dropped ? null : (
                <>
                  {component.ask ? <Ask component={component} /> : null}
                  {component.answered && !component.ask ? (
                    <p className="text-sm">
                      <span className="text-muted">You answered:</span> <span className="font-semibold">{component.answered}</span>
                    </p>
                  ) : null}
                  {holds(component) ? (
                    <>
                      {component.body ? <Body text={component.body} /> : parts.length === 0 ? <Asked component={component} /> : null}
                      <Holder
                        component={component}
                        parts={parts}
                        render={(part) => <ComponentCard component={part} nested pointed={false} onAbout={onAbout} />}
                      />
                      {component.state === "exploring" ? <Working /> : null}
                    </>
                  ) : (
                    <Kind {...props} />
                  )}
                </>
              )}
              <Oops error={error} />
              {more ? <More component={component} pointed={pointed} onAbout={onAbout} onEdit={() => setEditing(true)} /> : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** What can be done with any card: ask about it, put it right, set it aside, see how it got here. */
function More({ component, pointed, onAbout, onEdit }: { component: Component; pointed: boolean; onAbout: (id: string | undefined) => void; onEdit: () => void }) {
  const save = useMutation(api.viewer.saveComponent);
  const remove = useMutation(api.viewer.removeComponent);
  const { busy, error, attempt } = useAttempt();
  const [removing, setRemoving] = useState(false);

  if (removing) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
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
    <div className="border-t border-line pt-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className={fine}>
          {KINDS[component.kind].label}
          {still(component) ? "" : ` · ${stateWord(component)}`}
        </span>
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
      <Oops error={error} />
    </div>
  );
}

const LISTED: readonly ComponentKind[] = ["checklist", "procedure", "pipeline", "log"];
const WITH_WHO: Partial<Record<ComponentKind, string>> = { message: "To", follow_up: "Waiting on", bill: "Paid to", person: "Their part", reference: "From" };
const WITH_VALUE: Partial<Record<ComponentKind, string>> = { spec: "Value, with its unit", metric: "Unit" };
const WITH_REPEATS: readonly ComponentKind[] = ["bill", "habit", "routine"];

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
  const [who, setWho] = useState(component.who ?? "");
  const [value, setValue] = useState(component.value ?? "");
  const [repeats, setRepeats] = useState(component.repeats ?? "");
  const [lines, setLines] = useState(component.items.map((item) => item.text).join("\n"));
  const [stages, setStages] = useState(component.stages.join(", "));
  const money = (text: string) => (text.trim() === "" ? null : Number(text));
  const listed = LISTED.includes(component.kind);
  const due = component.kind === "bill" || component.kind === "follow_up";

  async function submit(event: FormEvent) {
    event.preventDefault();
    // A line kept word for word keeps its tick, its stage and its date.
    const before = new Map(asLines(component.items).map((line) => [line.text, line]));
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
        ...(WITH_WHO[component.kind] ? { who: who.trim() ? who : null } : {}),
        ...(WITH_VALUE[component.kind] ? { value: value.trim() ? value : null } : {}),
        ...(WITH_REPEATS.includes(component.kind) ? { repeats: repeats.trim() ? repeats : null } : {}),
        ...(listed
          ? {
              items: lines
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean)
                .map((text) => before.get(text) ?? { text }),
            }
          : {}),
        ...(component.kind === "pipeline" ? { stages: stages.split(",").map((stage) => stage.trim()).filter(Boolean) } : {}),
      }),
    );
    if (done) onDone();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm">
        Title
        <input value={title} onChange={(event) => setTitle(event.target.value)} required className={`mt-1 w-full ${field}`} />
      </label>
      {still(component) ? null : (
        <label className="block text-sm">
          Where it stands
          <select value={state} onChange={(event) => setState(event.target.value as ComponentState)} className={`mt-1 block ${field}`}>
            {COMPONENT_STATES.map((option) => (
              <option key={option} value={option}>
                {STATES_OF[component.kind]?.[option] ?? STATES[option]}
              </option>
            ))}
          </select>
        </label>
      )}
      {listed ? (
        <label className="block text-sm">
          {component.kind === "procedure" ? "Steps, one a line" : component.kind === "log" ? "Entries, one a line" : "Lines, one a line"}
          <textarea value={lines} onChange={(event) => setLines(event.target.value)} rows={Math.min(Math.max(lines.split("\n").length + 1, 3), 16)} className={`mt-1 w-full ${field}`} />
        </label>
      ) : null}
      {component.kind === "pipeline" ? (
        <label className="block text-sm">
          Stages, in order, with commas between
          <input value={stages} onChange={(event) => setStages(event.target.value)} placeholder="Demo, Recorded, Mixed" className={`mt-1 w-full ${field}`} />
        </label>
      ) : null}
      <label className="block text-sm">
        {component.kind === "message" || component.kind === "document" ? "The draft" : component.kind === "note" ? "Text" : "What is known"}
        <textarea value={body} onChange={(event) => setBody(event.target.value)} rows={Math.min(Math.max(body.split("\n").length + 1, 3), 16)} className={`mt-1 w-full ${field}`} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        {WITH_WHO[component.kind] ? (
          <label className="block text-sm">
            {WITH_WHO[component.kind]}
            <input value={who} onChange={(event) => setWho(event.target.value)} className={`mt-1 w-full ${field}`} />
          </label>
        ) : null}
        {WITH_VALUE[component.kind] ? (
          <label className="block text-sm">
            {WITH_VALUE[component.kind]}
            <input value={value} onChange={(event) => setValue(event.target.value)} className={`mt-1 w-full ${field}`} />
          </label>
        ) : null}
        {WITH_REPEATS.includes(component.kind) ? (
          <label className="block text-sm">
            How often
            <input value={repeats} onChange={(event) => setRepeats(event.target.value)} placeholder="Monthly" className={`mt-1 w-full ${field}`} />
          </label>
        ) : null}
        {still(component) && component.kind !== "reference" ? null : (
          <>
            <label className="block text-sm">
              {due ? (component.kind === "bill" ? "Due" : "Check back") : "When"}
              <input value={start} onChange={(event) => setStart(event.target.value)} placeholder="2026-12-18 or 2026-12-18T19:30" className={`mt-1 w-full ${field}`} />
            </label>
            <label className="block text-sm">
              Where
              <input value={place} onChange={(event) => setPlace(event.target.value)} className={`mt-1 w-full ${field}`} />
            </label>
            <label className="block text-sm">
              {component.kind === "bill" ? "Amount" : "Planned cost"}
              <input value={planned} onChange={(event) => setPlanned(event.target.value)} inputMode="decimal" className={`mt-1 w-full ${field}`} />
            </label>
            <label className="block text-sm">
              {component.kind === "bill" ? "Paid" : "Spent"}
              <input value={spent} onChange={(event) => setSpent(event.target.value)} inputMode="decimal" className={`mt-1 w-full ${field}`} />
            </label>
          </>
        )}
        <label className="block text-sm sm:col-span-2">
          Link
          <input type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…" className={`mt-1 w-full ${field}`} />
        </label>
      </div>
      <Oops error={error} />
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
