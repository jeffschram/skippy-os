"use client";

import { Check } from "@phosphor-icons/react";
import { api } from "@convex/_generated/api";
import { useMutation } from "convex/react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { eventTime, useEventDone, type EventItem, type RecurrenceItem } from "./calendar-parts";
import { ItemIcon } from "./item-icon";
import { card, problem, showClock, toneOf } from "./parts";
import { PlaceLink } from "./place";
import type { Task } from "./tasks";
import { useNow } from "./use-now";

/**
 * A day as a column of cards, for Home's Today and Upcoming and the Agenda.
 * Each card has its time inside on the left ("9:30 AM", "All day", "Due
 * today"), the title and a line under it, and a round tick on the right. The
 * thing's icon sits outside the card in its project's colour, level with the
 * title, and a dotted line joins the icons down the day.
 */

/** One thing in a day: an event, a task or something that recurs, with the instant it is placed at. */
export type Entry =
  | { kind: "event"; at: number; event: EventItem }
  | { kind: "task"; at: number; task: Task }
  | { kind: "recurrence"; at: number; item: RecurrenceItem };

const KIND_ORDER = { event: 0, task: 1, recurrence: 2 } as const;
// A task with only a date is stored at the end of its day, so it falls after the timed things.
// A recurrence has only a date, so it goes there too.
const endOfDay = (date: string) => new Date(`${date}T23:59:59`).getTime();
const taskAt = (task: Task) => Date.parse(task.due?.at ?? task.scheduledFor?.at ?? "");
// All-day events lead the day, as the background to it.
const placed = (entry: Entry) => (entry.kind === "event" && entry.event.allDay ? -Infinity : entry.at);

/** Events, tasks and recurrences in one list, in time order, all-day events first. */
export function timeline(events: EventItem[], tasks: Task[], recurrences: RecurrenceItem[]): Entry[] {
  return [
    ...events.map((event): Entry => ({ kind: "event", at: Date.parse(event.start.at), event })),
    ...tasks.map((task): Entry => ({ kind: "task", at: taskAt(task), task })),
    ...recurrences.map((item): Entry => ({ kind: "recurrence", at: endOfDay(item.nextDue), item })),
  ].sort((a, b) => placed(a) - placed(b) || a.at - b.at || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

/** Today as the browser counts it, such as 2026-12-05. */
function localToday(now: number): string {
  const day = new Date(now);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}

export function Timeline({ entries }: { entries: Entry[] }) {
  const today = localToday(useNow());
  return (
    <ul className="space-y-2.5">
      {entries.map((entry) =>
        entry.kind === "event" ? (
          <EventEntry key={`event:${entry.event.id}`} event={entry.event} />
        ) : entry.kind === "recurrence" ? (
          <RecurrenceEntry key={`recurrence:${entry.item.id}`} item={entry.item} today={today} />
        ) : (
          <TaskEntry key={`task:${entry.task.id}`} task={entry.task} today={today} />
        ),
      )}
    </ul>
  );
}

/** When a dated thing falls, in the card's left column. */
function dueWords(date: string, today: string): string {
  return date < today ? "Overdue" : date === today ? "Due today" : "Due";
}

const clockOf = (at: string) => new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

function EventEntry({ event }: { event: EventItem }) {
  const state = useEventDone(event);
  return (
    <Row
      icon={<ItemIcon kind="event" title={event.title} location={event.location} work={event.work} size="mark" tone={toneOf(event.project)} />}
      when={event.allDay ? "All day" : showClock(event.start.time)}
      title={event.title}
      href={`?item=event:${event.id}`}
      done={state.done}
      fixed={state.over}
      toggleLabel={state.label}
      onToggle={state.toggle}
      error={state.error}
    >
      {[event.allDay ? (event.end && event.end.date !== event.start.date ? eventTime(event) : undefined) : eventTime(event), event.project]
        .filter(Boolean)
        .join(" · ")}
      {event.location ? (
        <>
          {event.project || !event.allDay ? " · " : null}
          <PlaceLink location={event.location} />
        </>
      ) : null}
    </Row>
  );
}

function TaskEntry({ task, today }: { task: Task; today: string }) {
  const save = useMutation(api.viewer.saveTask);
  const [error, setError] = useState<string>();
  const closed = task.status === "done" || task.status === "cancelled";
  const at = task.due?.at ?? task.scheduledFor?.at;
  const when = task.hasTime && at ? clockOf(at) : task.due ? dueWords(task.due.date, today) : task.scheduledFor ? "Planned" : "";

  async function toggle() {
    setError(undefined);
    try {
      await save({ id: task.id, status: closed ? "todo" : "done" });
    } catch (caught) {
      setError(problem(caught));
    }
  }

  const details = [
    task.status === "in_progress" ? "in progress" : undefined,
    task.status === "waiting" ? `waiting${task.waitingOn ? ` on ${task.waitingOn}` : ""}` : undefined,
    task.commitment === "want" ? "optional" : undefined,
    !task.project ? task.area : undefined,
  ].filter(Boolean);
  return (
    <Row
      icon={<ItemIcon kind="task" title={task.title} location={task.location} size="mark" tone={toneOf(task.project ?? task.area)} />}
      when={when}
      title={task.title}
      href={`?task=${task.id}`}
      done={closed}
      toggleLabel={closed ? `Reopen "${task.title}"` : `Mark "${task.title}" done`}
      onToggle={toggle}
      error={error}
    >
      {task.project ? (
        <Link href={`/projects/${task.project}`} className="hover:underline">
          {task.project}
        </Link>
      ) : null}
      {task.project && details.length > 0 ? " · " : null}
      {details.join(" · ")}
      {task.location ? (
        <>
          {task.project || details.length > 0 ? " · " : null}
          <PlaceLink location={task.location} />
        </>
      ) : null}
    </Row>
  );
}

function RecurrenceEntry({ item, today }: { item: RecurrenceItem; today: string }) {
  const complete = useMutation(api.viewer.completeRecurrence);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run(skip: boolean) {
    setBusy(true);
    setError(undefined);
    try {
      await complete({ id: item.id, due: item.nextDue, ...(skip ? { skip } : {}) });
    } catch (caught) {
      setError(problem(caught));
    } finally {
      setBusy(false);
    }
  }

  const active = item.status === "active";
  return (
    <Row
      icon={<ItemIcon kind="recurrence" title={item.title} size="mark" tone={toneOf(item.area)} />}
      when={active ? dueWords(item.nextDue, today) : "Paused"}
      title={item.title}
      href={`?item=recurrence:${item.id}`}
      done={false}
      fixed={busy || !active}
      toggleLabel={`Mark "${item.title}" done for ${item.nextDue}`}
      onToggle={() => run(false)}
      error={error}
    >
      {[item.repeats.toLowerCase(), item.area].filter(Boolean).join(" · ")}
      {active ? (
        <>
          {" · "}
          <button type="button" disabled={busy} onClick={() => run(true)} className="underline underline-offset-2 hover:text-foreground">
            skip this one
          </button>
        </>
      ) : null}
    </Row>
  );
}

/**
 * One card and its icon. The icon's column carries the dotted line down to the
 * next card's icon; the last card's line is hidden.
 */
function Row({
  icon,
  when,
  title,
  href,
  done,
  fixed,
  toggleLabel,
  onToggle,
  error,
  children,
}: {
  icon: ReactNode;
  when: string;
  title: string;
  href: string;
  done: boolean;
  /** The tick cannot be changed, such as an event that is over. */
  fixed?: boolean;
  toggleLabel: string;
  onToggle: () => void;
  error?: string;
  children: ReactNode;
}) {
  return (
    <li className="group flex gap-3 sm:gap-4">
      <div className="relative flex w-6 shrink-0 justify-center sm:w-7">
        <span className={`relative z-10 mt-[18px] flex h-6 items-center bg-background ${done ? "opacity-45" : ""}`}>{icon}</span>
        <span aria-hidden className="absolute top-[46px] -bottom-[24px] left-1/2 -translate-x-1/2 border-l-2 border-dotted border-foreground/20 group-last:hidden" />
      </div>
      <div className={`flex min-w-0 flex-1 items-start gap-1 py-4 pr-3 pl-4 sm:pl-5 ${card}`}>
        <span className={`w-[5.25rem] shrink-0 pt-px text-sm leading-6 font-medium sm:w-24 ${done ? "text-foreground/40" : "text-muted"}`}>{when}</span>
        <div className="min-w-0 flex-1">
          <Link
            href={href}
            scroll={false}
            className={`block text-base leading-6 font-semibold tracking-[-0.01em] underline-offset-2 hover:underline ${done ? "text-muted line-through" : ""}`}
          >
            {title}
          </Link>
          <p className={`truncate text-sm ${done ? "text-foreground/40" : "text-muted"}`}>{children}</p>
          {error ? <p className="mt-1 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
        </div>
        <button
          type="button"
          onClick={onToggle}
          disabled={fixed}
          aria-pressed={done}
          aria-label={toggleLabel}
          title={toggleLabel}
          className={`ml-1 grid size-9 shrink-0 place-items-center self-center rounded-full border ${
            done ? "border-foreground bg-foreground text-background" : "border-foreground/20 text-foreground/35 hover:border-foreground/50 hover:text-foreground"
          } ${fixed ? "cursor-default" : ""}`}
        >
          <Check aria-hidden size={16} weight="bold" />
        </button>
      </div>
    </li>
  );
}
