"use client";

import { PencilSimple } from "@phosphor-icons/react";
import { api } from "@convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ChatBox, Messages, replyIsComing, Status, useAway } from "./chat-thread";
import { Space } from "./space";
import { ToggleButton } from "./details-window";
import { Files } from "./files";
import { MarkdownText } from "./markdown";
import { OwnerPage } from "./owner-page";
import { button, card, Dot, FINISHES, pinnedFoot, THREAD, toneOf } from "./parts";
import { fromToday, Panel, PLAN_STAGES, problem, Quiet, showDay, showTime, staleNote, Tag, words } from "./parts";
import { ClaudeHome } from "./threads-board";
import { AddTask, TaskList, type Task } from "./tasks";
import { useNow } from "./use-now";
import { Loading } from "./loading-screen";

/**
 * One Thread: a request and whatever has gathered under it. The page is its
 * space: the components and where each stands, the itinerary and budget
 * worked out from them, and its tasks. What a long-running Thread also keeps
 * (status reports, phases, files, notes) is folded below. There is no chat
 * beside it: the box at the foot is where the owner asks, and above it is
 * only the latest reply.
 */

type Page = NonNullable<FunctionReturnType<typeof api.viewer.thread>>;
type Thread = Page["thread"];

const STATUSES = ["idea", "active", "paused", "completed", "archived"] as const;
const HEALTHS = ["on_track", "at_risk", "blocked"] as const;
const field = "rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm";

export function ThreadPage() {
  const { slug } = useParams<{ slug: string }>();
  return (
    <OwnerPage foot>
      {/* Keyed by the thread, so moving to another one starts out reading, not editing. */}
      <Opened key={slug} slug={slug} />
    </OwnerPage>
  );
}

function Opened({ slug }: { slug: string }) {
  const page = useQuery(api.viewer.thread, { slug, now: useNow() });
  // Edit swaps the summary and badges for the form and the selectors.
  const [editing, setEditing] = useState(false);
  // The component the box at the foot is pointed at.
  const [about, setAbout] = useState<string>();
  if (page === undefined) return <Loading />;
  if (page === null) {
    return (
      <div>
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.02em] sm:text-3xl">No such {THREAD.one.toLowerCase()}</h1>
        <p className="mt-3">
          Nothing is filed under <code className="font-mono text-sm">{slug}</code>.{" "}
          <Link href="/threads" className="underline underline-offset-2">
            See all {THREAD.many.toLowerCase()}
          </Link>
        </p>
      </div>
    );
  }
  const { thread } = page;
  const stale = staleNote(thread);
  // One that ends on a date: a trip, a holiday, a party.
  const plan = thread.finish === "date";
  const stage = thread.stage ? PLAN_STAGES[thread.stage] : undefined;
  const pointed = page.components.find((component) => component.id === about);
  // The record behind the space: what a long-running Thread keeps. Shown open only where there is something in it.
  const hasRecord = page.recentUpdates.length > 0 || page.phases.length > 0 || Boolean(thread.description) || Boolean(thread.notesPad);
  return (
    <div className="flex min-h-[calc(100dvh-6rem)] flex-col">
      <div className="flex-1 space-y-10 pb-10">
        <div>
          <p className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-muted">
            <Dot tone={toneOf(thread.slug)} className="mt-0" />
            {thread.slug}
          </p>
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.02em] sm:text-3xl">{editing ? "Edit" : thread.title}</h1>
            <div className="flex shrink-0 items-center gap-2">
              <ToggleButton active={editing} label={editing ? "Stop editing" : "Edit"} onClick={() => setEditing(!editing)}>
                <PencilSimple aria-hidden size={18} weight={editing ? "fill" : "regular"} />
              </ToggleButton>
            </div>
          </div>
          {editing ? (
            <div className="mt-4 space-y-6">
              <HeaderForm thread={thread} onDone={() => setEditing(false)} />
              <Settings thread={thread} />
            </div>
          ) : (
            <>
              {thread.summary ? <Summary text={thread.summary} /> : null}
              {/* What was first asked, when the title and summary do not already say it. */}
              {thread.request && !thread.summary && thread.request.trim() !== thread.title.trim() ? <Summary text={thread.request} /> : null}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {stale ? <Tag kind="at_risk">{stale}</Tag> : null}
                {thread.kind === "code" ? <Tag>code</Tag> : thread.finish && thread.finish !== "tasks" ? <Tag>{FINISHES[thread.finish].label}</Tag> : null}
                {stage ? <Tag kind={stage.tag}>{stage.label}</Tag> : null}
                {thread.finish === "ongoing" ? null : thread.targetDate ? (
                  <Tag>{plan ? `${showDay(thread.targetDate)}, ${fromToday(thread.targetDate)}` : `target ${showDay(thread.targetDate)}`}</Tag>
                ) : thread.roughDate ? (
                  <Tag>{thread.roughDate}</Tag>
                ) : plan ? (
                  <Tag kind="at_risk">no date yet</Tag>
                ) : null}
                {thread.status === "active" ? null : <Tag>{words(thread.status)}</Tag>}
                {thread.health && thread.finish !== "date" ? <Tag kind={thread.health}>{words(thread.health)}</Tag> : null}
              </div>
              <ClaudeHome home={thread.claudeHome} />
            </>
          )}
        </div>

        <Space page={page} about={about} onAbout={setAbout} />

        {page.openTasks.length > 0 || page.closedTaskCount > 0 || page.components.length === 0 ? (
          <Panel title={plan ? "To arrange" : "Tasks"} note={`${page.openTasks.length} open`}>
            {page.openTasks.length === 0 ? <Quiet>Nothing open.</Quiet> : <ByPhase tasks={page.openTasks} phases={page.phases} />}
            <AddTask thread={thread.slug} />
            {page.recentlyClosedTasks.length > 0 ? (
              <details className="mt-6">
                <summary className="cursor-pointer text-sm text-foreground/60">
                  {page.closedTaskCount} closed
                  {page.closedTaskCount > page.recentlyClosedTasks.length ? `, showing the latest ${page.recentlyClosedTasks.length}` : ""}
                </summary>
                <div className="mt-3">
                  <TaskList tasks={page.recentlyClosedTasks} />
                </div>
              </details>
            ) : null}
          </Panel>
        ) : (
          <AddTask thread={thread.slug} />
        )}

        <details open={hasRecord && page.components.length === 0} className="group">
          <summary className="cursor-pointer text-sm font-semibold text-muted">Status, phases, files and notes</summary>
          <div className="mt-6 space-y-10">
            <Description thread={thread} />
            <Panel title="Status">
              {page.recentUpdates.length === 0 ? (
                <Quiet>No status reports yet. Claude adds one when it works on this from a Claude Project or a code folder.</Quiet>
              ) : (
                <ul className="space-y-4">
                  {page.recentUpdates.map((update, index) => (
                    <li key={update.at ?? index}>
                      <p className="text-sm text-foreground/60">
                        {update.by}
                        {update.fromSweep ? " · from the nightly sweep, written from commits" : ""}
                        {update.at ? ` · ${showTime(update.at)}` : ""}
                        {update.health ? ` · ${words(update.health)}` : ""}
                      </p>
                      {update.milestone ? <p className="mt-1 text-sm font-medium">{update.milestone}</p> : null}
                      <p className="mt-1 text-base whitespace-pre-wrap">{update.note}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Phases thread={thread.slug} phases={page.phases} />
            <Panel title="Files">
              <Files type="thread" id={thread.slug} />
            </Panel>
            <Notes thread={thread} />
          </div>
        </details>
      </div>

      <ReplyStrip slug={thread.slug} pointed={pointed ? { id: pointed.id, title: pointed.title } : undefined} onUnpoint={() => setAbout(undefined)} />
    </div>
  );
}

/**
 * The foot of a Thread's page: the box to write in, and above it the one
 * latest reply. This is not a chat to read back through: the page is the
 * record, and the reply is only what was just said about it. The whole
 * exchange is still there, folded away, for when it is wanted.
 */
function ReplyStrip({ slug, pointed, onUnpoint }: { slug: string; pointed?: { id: string; title: string }; onUnpoint: () => void }) {
  const data = useQuery(api.viewerChat.itemChat, { type: "thread", id: slug });
  const chat = data?.chat ?? null;
  const away = useAway(chat);
  const [all, setAll] = useState(false);
  const [hidden, setHidden] = useState<string>();
  const last = chat?.messages.at(-1);
  const reply = last?.role === "assistant" ? last : undefined;
  const asked = chat ? [...chat.messages].reverse().find((message) => message.role === "user") : undefined;
  const coming = replyIsComing(chat);
  const show = chat && reply && (coming || hidden !== reply.id);
  return (
    <div className={pinnedFoot}>
      {chat && all ? (
        <div className="mb-3 flex max-h-[50dvh] flex-col">
          <Messages chat={chat} boxed />
        </div>
      ) : show ? (
        <div aria-live="polite" className={`mb-3 ${card} px-4 py-3`}>
          {asked ? <p className="mb-1 truncate text-sm text-muted">You: {asked.content}</p> : null}
          {reply.content ? (
            <div className="max-h-36 overflow-y-auto">
              <MarkdownText text={reply.content} className="text-base leading-7 text-foreground/85" />
            </div>
          ) : null}
          <Status chat={chat} away={away} />
        </div>
      ) : null}
      {chat && chat.messages.length > 0 ? (
        <p className="mb-2 flex gap-4 px-1 text-sm">
          <button type="button" onClick={() => setAll(!all)} className="text-muted underline underline-offset-2">
            {all ? "Show only the latest" : "Everything said"}
          </button>
          {show && !all && !coming ? (
            <button type="button" onClick={() => setHidden(reply.id)} className="text-muted underline underline-offset-2">
              Put the reply away
            </button>
          ) : null}
        </p>
      ) : null}
      {pointed ? (
        <p className="mb-2 flex items-center gap-2 px-1 text-sm">
          <span className="min-w-0 truncate">
            About <span className="font-semibold">{pointed.title}</span>
          </span>
          <button type="button" onClick={onUnpoint} className="shrink-0 text-muted underline underline-offset-2">
            the whole thing instead
          </button>
        </p>
      ) : null}
      <ChatBox
        chat={chat}
        about={{ type: "thread", id: slug }}
        component={pointed?.id}
        onSent={onUnpoint}
        placeholder={pointed ? `Ask or say something about ${pointed.title}` : "What do you need? Add to this, change it, or ask"}
      />
    </div>
  );
}

/** The edit form for the title, summary, dates and Claude home. The selectors for type, status and the rest sit under it. */
function HeaderForm({ thread, onDone }: { thread: Thread; onDone: () => void }) {
  const save = useMutation(api.viewer.saveThread);
  const [title, setTitle] = useState(thread.title);
  const [summary, setSummary] = useState(thread.summary ?? "");
  const [target, setTarget] = useState(thread.targetDate ?? "");
  const [rough, setRough] = useState(thread.roughDate ?? "");
  const [home, setHome] = useState<HomeDraft>(draftOf(thread.claudeHome));
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    try {
      await save({
        slug: thread.slug,
        title,
        summary: summary.trim() ? summary : null,
        targetDate: target || null,
        roughDate: rough.trim() ? rough : null,
        claudeHome: homeOf(home),
      });
      onDone();
    } catch (caught) {
      setError(problem(caught));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm">
        Title
        <input value={title} onChange={(event) => setTitle(event.target.value)} required className={`mt-1 w-full ${field}`} />
      </label>
      <label className="block text-sm">
        Summary
        <textarea value={summary} onChange={(event) => setSummary(event.target.value)} rows={3} className={`mt-1 w-full ${field}`} />
      </label>
      {thread.finish === "ongoing" ? null : (
        <div className="flex flex-wrap gap-4">
          <label className="block text-sm">
            {thread.finish === "date" ? "Date (the last day, for more than one)" : "Target date"}
            <input type="date" value={target} onChange={(event) => setTarget(event.target.value)} className={`mt-1 block ${field}`} />
          </label>
          <label className="block text-sm">
            Or roughly when
            <input
              value={rough}
              onChange={(event) => setRough(event.target.value)}
              placeholder="early spring"
              maxLength={100}
              className={`mt-1 block ${field}`}
            />
          </label>
        </div>
      )}
      <fieldset className="space-y-2">
        <legend className="text-sm">Where this Thread is worked on in Claude</legend>
        <select
          value={home.kind}
          onChange={(event) => setHome({ ...home, kind: event.target.value as HomeDraft["kind"] })}
          aria-label="Kind of Claude home"
          className={field}
        >
          <option value="none">Not set</option>
          <option value="claude_project">A Claude Project</option>
          <option value="code_folder">A code folder</option>
        </select>
        {home.kind !== "none" ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-sm">
              {home.kind === "claude_project" ? "Project name" : "Folder path"}
              <input
                value={home.where}
                onChange={(event) => setHome({ ...home, where: event.target.value })}
                required
                placeholder={home.kind === "claude_project" ? "As it is named in Claude" : "/Users/me/src/project"}
                className={`mt-1 w-full ${field}`}
              />
            </label>
            <label className="block text-sm">
              {home.kind === "claude_project" ? "Link to it in Claude" : "Link to the repository"}
              <input
                type="url"
                value={home.link}
                onChange={(event) => setHome({ ...home, link: event.target.value })}
                placeholder="https://… (optional)"
                className={`mt-1 w-full ${field}`}
              />
            </label>
          </div>
        ) : null}
      </fieldset>
      {error ? <p className="text-sm text-red-700 dark:text-red-300">{error}</p> : null}
      <div className="flex gap-2">
        <button type="submit" className={button}>
          Save
        </button>
        <button type="button" onClick={onDone} className={button}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** The Claude home as the edit form holds it: one name-or-path box and one link box, whichever kind is chosen. */
type HomeDraft = { kind: "none" | "claude_project" | "code_folder"; where: string; link: string };

function draftOf(home: Thread["claudeHome"]): HomeDraft {
  if (!home) return { kind: "none", where: "", link: "" };
  return home.kind === "claude_project"
    ? { kind: home.kind, where: home.name, link: home.url ?? "" }
    : { kind: home.kind, where: home.path, link: home.repoUrl ?? "" };
}

function homeOf(draft: HomeDraft): NonNullable<Thread["claudeHome"]> | null {
  const where = draft.where.trim();
  const link = draft.link.trim();
  if (draft.kind === "none" || !where) return null;
  return draft.kind === "claude_project"
    ? { kind: "claude_project", name: where, ...(link ? { url: link } : {}) }
    : { kind: "code_folder", path: where, ...(link ? { repoUrl: link } : {}) };
}

/** A long summary is cut to a few lines until asked for. */
function Summary({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 400;
  return (
    <div className="mt-2">
      <p className={`text-base whitespace-pre-wrap text-foreground/80 ${long && !open ? "line-clamp-4" : ""}`}>{text}</p>
      {long ? (
        <button type="button" onClick={() => setOpen(!open)} className="mt-1 text-sm text-foreground/60 underline underline-offset-2">
          {open ? "Show less" : "Show all"}
        </button>
      ) : null}
    </div>
  );
}

/** Open tasks under the phase they belong to, in plan order, with the rest below. */
function ByPhase({ tasks, phases }: { tasks: Task[]; phases: Page["phases"] }) {
  const inPhase = (id: string) => tasks.filter((task) => task.phaseId === id);
  const known = new Set(phases.map((phase) => String(phase.id)));
  const loose = tasks.filter((task) => !task.phaseId || !known.has(task.phaseId));
  const groups = phases.filter((phase) => inPhase(phase.id).length > 0);
  if (groups.length === 0) return <TaskList tasks={tasks} />;
  return (
    <div className="space-y-6">
      {groups.map((phase) => (
        <div key={phase.id}>
          <h3 className="mb-2 text-sm font-medium text-foreground/60">
            {phase.order}. {phase.title}
          </h3>
          <TaskList tasks={inPhase(phase.id)} />
        </div>
      ))}
      {loose.length > 0 ? (
        <div>
          <h3 className="mb-2 text-sm font-medium text-foreground/60">Not in a phase</h3>
          <TaskList tasks={loose} />
        </div>
      ) : null}
    </div>
  );
}

const PHASE_STATUSES = ["planned", "active", "done"] as const;

/** The plan: a phase can be added, renamed, moved up or down and removed, and its status changed in place. */
function Phases({ thread, phases }: { thread: string; phases: Page["phases"] }) {
  const save = useMutation(api.viewer.savePhase);
  const move = useMutation(api.viewer.movePhase);
  const remove = useMutation(api.viewer.removePhase);
  const [title, setTitle] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; title: string }>();
  const [removing, setRemoving] = useState<string>();
  const [error, setError] = useState<string>();

  async function attempt(change: () => Promise<unknown>) {
    setError(undefined);
    try {
      await change();
      return true;
    } catch (caught) {
      setError(problem(caught));
      return false;
    }
  }
  const run = (change: Parameters<typeof save>[0]) => attempt(() => save(change));
  const quiet = "text-sm text-foreground/60 underline underline-offset-2 disabled:no-underline disabled:opacity-40";

  async function add(event: FormEvent) {
    event.preventDefault();
    if (title.trim() && (await run({ thread, title }))) setTitle("");
  }

  async function rename(event: FormEvent) {
    event.preventDefault();
    if (renaming && (await run({ id: renaming.id, title: renaming.title }))) setRenaming(undefined);
  }

  return (
    <Panel title="Phases">
      {phases.length === 0 ? <Quiet>No phases. Add one to lay out a plan.</Quiet> : null}
      <ol className="space-y-2">
        {phases.map((phase, index) => (
          <li key={phase.id} className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {removing === phase.id ? (
              <>
                <span className="flex-1 text-base">
                  Remove “{phase.title}”? Its tasks stay in the Thread. This cannot be undone.
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await attempt(() => remove({ id: phase.id }));
                    setRemoving(undefined);
                  }}
                  className={button}
                >
                  Remove phase
                </button>
                <button type="button" onClick={() => setRemoving(undefined)} className={button}>
                  Keep
                </button>
              </>
            ) : renaming?.id === phase.id ? (
              <form onSubmit={rename} className="flex flex-1 flex-wrap gap-2">
                <input
                  value={renaming.title}
                  onChange={(event) => setRenaming({ id: phase.id, title: event.target.value })}
                  aria-label="Phase title"
                  required
                  className={`min-w-48 flex-1 ${field}`}
                />
                <button type="submit" className={button}>
                  Save
                </button>
                <button type="button" onClick={() => setRenaming(undefined)} className={button}>
                  Cancel
                </button>
              </form>
            ) : (
              <>
                <span className={`flex-1 text-base ${phase.status === "done" ? "text-foreground/60" : ""}`}>
                  {phase.order}. {phase.title}
                </span>
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => attempt(() => move({ id: phase.id, direction: "up" }))}
                  aria-label={`Move phase ${phase.title} up`}
                  className={quiet}
                >
                  Up
                </button>
                <button
                  type="button"
                  disabled={index === phases.length - 1}
                  onClick={() => attempt(() => move({ id: phase.id, direction: "down" }))}
                  aria-label={`Move phase ${phase.title} down`}
                  className={quiet}
                >
                  Down
                </button>
                <button type="button" onClick={() => setRenaming({ id: phase.id, title: phase.title })} className={quiet}>
                  Rename
                </button>
                <button type="button" onClick={() => setRemoving(phase.id)} aria-label={`Remove phase ${phase.title}`} className={quiet}>
                  Remove
                </button>
                <select
                  value={phase.status}
                  onChange={(event) => run({ id: phase.id, status: event.target.value as (typeof PHASE_STATUSES)[number] })}
                  aria-label={`Status of phase ${phase.title}`}
                  className={field}
                >
                  {PHASE_STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </>
            )}
          </li>
        ))}
      </ol>
      <form onSubmit={add} className="mt-4 flex flex-wrap gap-2">
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Add a phase"
          aria-label="New phase"
          className={`min-w-48 flex-1 ${field}`}
        />
        <button type="submit" disabled={!title.trim()} className={`${button} disabled:opacity-50`}>
          Add
        </button>
      </form>
      {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
    </Panel>
  );
}

/** Type, how it ends, status, health and the total to stay within. Each saves as soon as it is changed. */
function Settings({ thread }: { thread: Thread }) {
  const save = useMutation(api.viewer.saveThread);
  const [error, setError] = useState<string>();

  async function change(fields: {
    kind?: Thread["kind"];
    finish?: NonNullable<Thread["finish"]>;
    status?: Thread["status"];
    health?: NonNullable<Thread["health"]> | null;
  }) {
    setError(undefined);
    try {
      await save({ slug: thread.slug, ...fields });
    } catch (caught) {
      setError(problem(caught));
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-4">
        <label className="text-sm">
          Type{" "}
          <select value={thread.kind} onChange={(event) => change({ kind: event.target.value as Thread["kind"] })} className={field}>
            <option value="general">Thread</option>
            <option value="code">Code</option>
          </select>
        </label>
        {thread.finish ? (
          <label className="text-sm">
            Ends{" "}
            <select
              value={thread.finish}
              onChange={(event) => change({ finish: event.target.value as NonNullable<Thread["finish"]> })}
              className={field}
            >
              {(Object.keys(FINISHES) as (keyof typeof FINISHES)[]).map((value) => (
                <option key={value} value={value}>
                  {FINISHES[value].choice}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="text-sm">
          Status{" "}
          <select
            value={thread.status}
            onChange={(event) => change({ status: event.target.value as Thread["status"] })}
            className={field}
          >
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {words(value)}
              </option>
            ))}
          </select>
        </label>
        {thread.finish === "date" ? null : (
          <label className="text-sm">
            Health{" "}
            <select
              value={thread.health ?? ""}
              onChange={(event) => change({ health: (event.target.value || null) as NonNullable<Thread["health"]> | null })}
              className={field}
            >
              <option value="">not set</option>
              {HEALTHS.map((value) => (
                <option key={value} value={value}>
                  {words(value)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <BudgetTotal thread={thread} />
      {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
    </div>
  );
}

/** The total the components' costs are added up against. Saved on leaving the box. */
function BudgetTotal({ thread }: { thread: Thread }) {
  const save = useMutation(api.viewer.saveThread);
  const [text, setText] = useState(thread.budget?.toString() ?? "");
  const [error, setError] = useState<string>();

  async function keep() {
    const amount = text.trim() === "" ? null : Number(text);
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) return setError("A budget is a number, such as 1500.");
    if (amount === (thread.budget ?? null)) return;
    setError(undefined);
    try {
      await save({ slug: thread.slug, budget: amount });
    } catch (caught) {
      setError(problem(caught));
    }
  }

  return (
    <label className="mt-3 block text-sm">
      Budget to stay within{" "}
      <input value={text} onChange={(event) => setText(event.target.value)} onBlur={keep} inputMode="decimal" placeholder="none" className={`w-28 ${field}`} />
      {error ? <span className="ml-2 text-red-700 dark:text-red-300">{error}</span> : null}
    </label>
  );
}

/**
 * The longer account of the Thread, written in Markdown and shown formatted.
 * A long one is cut to a screen until asked for. Editing has a preview.
 */
function Description({ thread }: { thread: Thread }) {
  const save = useMutation(api.viewer.saveThread);
  const [draft, setDraft] = useState<string>();
  const [preview, setPreview] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const text = thread.description ?? "";
  const long = text.length > 1200 || text.split("\n").length > 24;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    try {
      await save({ slug: thread.slug, description: draft?.trim() ? draft : null });
      setDraft(undefined);
      setPreview(false);
    } catch (caught) {
      setError(problem(caught));
    }
  }

  const edit = (
    <button type="button" onClick={() => setDraft(text)} className="underline underline-offset-2">
      {text ? "Edit" : "Write one"}
    </button>
  );

  if (draft === undefined) {
    return (
      <Panel title="Description" note={edit}>
        {text ? (
          <div>
            <div className={long && !open ? "relative max-h-96 overflow-hidden" : undefined}>
              <MarkdownText text={text} page className="text-base" />
              {long && !open ? <div className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-background" /> : null}
            </div>
            {long ? (
              <button type="button" onClick={() => setOpen(!open)} className="mt-2 text-sm text-foreground/60 underline underline-offset-2">
                {open ? "Show less" : "Show all"}
              </button>
            ) : null}
          </div>
        ) : (
          <Quiet>No description yet: what the Thread is for, its scope and anything worth knowing.</Quiet>
        )}
      </Panel>
    );
  }

  return (
    <Panel title="Description">
      <form onSubmit={submit}>
        <div className="mb-2 flex gap-4 text-sm" role="tablist">
          {(["Write", "Preview"] as const).map((label) => {
            const selected = (label === "Preview") === preview;
            return (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setPreview(label === "Preview")}
                className={selected ? "font-medium underline underline-offset-4" : "text-foreground/60"}
              >
                {label}
              </button>
            );
          })}
        </div>
        {preview ? (
          <div className="min-h-32 rounded-md border border-foreground/20 px-3 py-2">
            {draft.trim() ? <MarkdownText text={draft} page className="text-base" /> : <Quiet>Nothing to preview.</Quiet>}
          </div>
        ) : (
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={Math.min(Math.max(draft.split("\n").length + 2, 10), 40)}
            aria-label="Thread description"
            placeholder={"## Goal\nWhat this Thread is for.\n\n## Scope\n- In\n- Out\n\nLinks: [the brief](https://…)"}
            autoFocus
            className={`w-full font-mono ${field}`}
          />
        )}
        <p className="mt-1 text-xs text-foreground/60">Markdown: ## headings, **bold**, *italics*, - lists, - [ ] checklists, [links](https://…), tables.</p>
        {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
        <div className="mt-2 flex gap-2">
          <button type="submit" className={button}>
            Save
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(undefined);
              setPreview(false);
              setError(undefined);
            }}
            className={button}
          >
            Cancel
          </button>
        </div>
      </form>
    </Panel>
  );
}

/** The Thread's free-form notes. Claude reads and writes the same pad. */
function Notes({ thread }: { thread: Thread & { notesPad: string } }) {
  const save = useMutation(api.viewer.saveThread);
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();
  const text = draft ?? thread.notesPad;
  const changed = draft !== undefined && draft !== thread.notesPad;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    try {
      await save({ slug: thread.slug, notesPad: text });
      setDraft(undefined);
    } catch (caught) {
      setError(problem(caught));
    }
  }

  return (
    <Panel title="Notes">
      <form onSubmit={submit}>
        <textarea
          value={text}
          onChange={(event) => setDraft(event.target.value)}
          rows={Math.min(Math.max(text.split("\n").length + 1, 6), 30)}
          aria-label="Thread notes"
          placeholder="Working notes. Claude reads these at the start of a session."
          className={`w-full font-mono ${field}`}
        />
        {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
        {changed ? (
          <div className="mt-2 flex gap-2">
            <button type="submit" className={button}>
              Save notes
            </button>
            <button type="button" onClick={() => setDraft(undefined)} className={button}>
              Discard
            </button>
          </div>
        ) : null}
      </form>
    </Panel>
  );
}
