"use client";

import { CaretRight, Check, Clock, MapPin } from "@phosphor-icons/react";
import { api } from "@convex/_generated/api";
import { COMPONENT_KINDS, DUE_KINDS, type ComponentKind } from "@skippy/shared";
import type { FunctionReturnType } from "convex/server";
import { useMutation } from "convex/react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ComponentCard, ThreadSlug, field, holds, KINDS, quiet, settled, stateWord, still, useAttempt, whenText, type Component } from "./component-card";
import { button, card, Panel, Quiet, showClock, showLongDay, showMoney } from "./parts";
import { PlaceLink } from "./place";

export type { Component } from "./component-card";

/**
 * What a Thread is made of, as its page shows it: the space. Each component
 * is a card drawn the way its kind calls for, with the next move on it as a
 * button. The ones waiting on the owner come first; then what is being worked
 * on; then what is settled, folded to a line each. What sits under a group, a
 * parts list, a roster, a board or a routine shows inside that card, a row
 * each. Claude chooses and moves the components; everything it does can be
 * changed or undone here.
 *
 * Two views are worked out from the components and never kept: the itinerary,
 * from everything with a time, and the budget, from everything with a cost.
 */

type Page = NonNullable<FunctionReturnType<typeof api.viewer.thread>>;

export function Space({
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
  // What sits under a holder shows inside the holder's card, so it is left out of the lists.
  const holders = new Set(page.components.filter(holds).map((component) => String(component.id)));
  const partsOf = new Map<string, Component[]>();
  const top: Component[] = [];
  for (const component of page.components) {
    const parent = component.parent ? String(component.parent) : undefined;
    if (parent && holders.has(parent)) partsOf.set(parent, [...(partsOf.get(parent) ?? []), component]);
    else top.push(component);
  }
  const parts = (component: Component) => partsOf.get(String(component.id)) ?? [];
  // A holder waits on the owner when one of its parts does.
  const waits = (component: Component) => component.waiting || parts(component).some((part) => part.waiting);
  const live = top.filter((component) => component.state !== "dropped");
  const waiting = live.filter(waits);
  const working = live.filter((component) => !waits(component) && !still(component) && !settled(component));
  const done = live.filter((component) => !waits(component) && !still(component) && settled(component));
  const notes = live.filter((component) => still(component) && !waits(component));
  const dropped = top.filter((component) => component.state === "dropped");
  const cards = (list: Component[], folded?: boolean) => (
    <ul className="space-y-2.5">
      {list.map((component) => (
        <li key={component.id}>
          <ComponentCard component={component} parts={parts(component)} folded={folded && parts(component).length === 0} pointed={about === component.id} onAbout={onAbout} />
        </li>
      ))}
    </ul>
  );

  return (
    <ThreadSlug value={page.thread.slug}>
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
      <AddComponent thread={page.thread.slug} />
    </div>
    </ThreadSlug>
  );
}

/**
 * Everything with a time, in order: the Thread's events that are set, by day,
 * and under them what has a time in mind but is not settled yet. Each is a
 * row that opens; the next one to come starts open. Shown once there is more
 * than one, or for a Thread that ends on a date.
 */
function Itinerary({ page }: { page: Page }) {
  const onCalendar = new Set(page.events.map((event) => String(event.id)));
  const pending = page.components
    .filter((component) => component.start && !DUE_KINDS.includes(component.kind) && component.state !== "dropped" && component.state !== "done" && !(component.eventId && onCalendar.has(String(component.eventId))))
    .sort((a, b) => a.start!.at.localeCompare(b.start!.at));
  const plan = page.thread.finish === "date";
  const count = page.events.length + pending.length;
  // The next one still to come starts open.
  const [now] = useState(() => new Date().toISOString());
  const next = page.events.find((event) => !event.doneAt && event.overAt > now);
  const [open, setOpen] = useState<string | undefined>(next ? String(next.id) : undefined);
  if (count === 0 || (count < 2 && !plan && pending.length > 0)) return null;
  const days = new Map<string, Page["events"]>();
  for (const event of page.events) days.set(event.start.date, [...(days.get(event.start.date) ?? []), event]);
  const from = new Map(page.components.filter((component) => component.eventId).map((component) => [String(component.eventId), component]));
  return (
    <Panel title={plan || pending.length > 0 ? "Itinerary" : "Coming up"} note={`${page.events.length} set${pending.length > 0 ? ` · ${pending.length} not yet` : ""}`} bare>
      <div className={`${card} divide-y divide-line px-4`}>
        {[...days].map(([day, list]) => (
          <div key={day} className="py-3">
            <h3 className="text-xs font-semibold text-muted">{showLongDay(day)}</h3>
            <ul>
              {list.map((event) => {
                const id = String(event.id);
                const shown = open === id;
                const over = !!event.doneAt || event.overAt <= now;
                const component = from.get(id);
                return (
                  <li key={id}>
                    <button type="button" onClick={() => setOpen(shown ? undefined : id)} aria-expanded={shown} className="flex w-full items-center gap-3 py-1.5 text-left text-sm">
                      <span className="w-16 shrink-0 text-xs text-muted">{event.allDay ? "All day" : showClock(event.start.time)}</span>
                      <span className={`min-w-0 flex-1 truncate ${over ? "text-muted" : "font-semibold"}`}>{event.title}</span>
                      {over ? <Check aria-hidden size={14} weight="bold" className="shrink-0 text-muted" /> : null}
                      <CaretRight aria-hidden size={12} className={`shrink-0 text-muted transition-transform ${shown ? "rotate-90" : ""}`} />
                    </button>
                    {shown ? (
                      <div className="mb-2 ml-[4.75rem] space-y-1.5 rounded-[10px] bg-background px-3 py-2.5 text-[0.8125rem] leading-[1.125rem]">
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
                          {event.allDay ? null : (
                            <span className="inline-flex items-center gap-1">
                              <Clock aria-hidden size={13} />
                              {showClock(event.start.time)}
                              {event.end ? ` to ${showClock(event.end.time)}` : ""}
                            </span>
                          )}
                          {event.location ? (
                            <span className="inline-flex items-center gap-1">
                              <MapPin aria-hidden size={13} />
                              <PlaceLink location={event.location} className="underline underline-offset-2" />
                            </span>
                          ) : null}
                        </p>
                        {event.description ? <p className="whitespace-pre-wrap">{event.description}</p> : null}
                        <p className="flex flex-wrap gap-x-4">
                          {component ? (
                            <a href={`#component-${component.id}`} className={quiet}>
                              {KINDS[component.kind].label}: {stateWord(component)}
                            </a>
                          ) : null}
                          <Link href={`?item=event:${event.id}`} scroll={false} className={quiet}>
                            Open
                          </Link>
                        </p>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {pending.length > 0 ? (
          <div className="py-3">
            <h3 className="text-xs font-semibold text-muted">Not set yet</h3>
            <ul>
              {pending.map((component) => (
                <li key={component.id} className="flex items-center gap-3 py-1.5 text-sm">
                  <span aria-hidden className="w-16 shrink-0 border-t border-dashed border-foreground/25" />
                  <a href={`#component-${component.id}`} className="min-w-0 flex-1 truncate font-medium underline-offset-2 hover:underline">
                    {component.title}
                  </a>
                  <span className="shrink-0 text-xs text-muted">{whenText(component)}</span>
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
  const saveThread = useMutation(api.viewer.saveThread);
  const { busy, error, attempt } = useAttempt();
  const [setting, setSetting] = useState<string>();
  if (costed.length === 0 && total === undefined) return null;
  async function setTotal(event: FormEvent) {
    event.preventDefault();
    const amount = setting?.trim() ? Number(setting) : null;
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) return;
    if (await attempt(() => saveThread({ slug: page.thread.slug, budget: amount }))) setSetting(undefined);
  }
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
      {setting !== undefined ? (
        <form onSubmit={setTotal} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            Total to keep to
            <input value={setting} onChange={(event) => setSetting(event.target.value)} inputMode="decimal" autoFocus className={`w-28 ${field}`} />
          </label>
          <button type="submit" disabled={busy} className={button}>
            Set
          </button>
          <button type="button" onClick={() => setSetting(undefined)} className={quiet}>
            Cancel
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => setSetting(total !== undefined ? String(total) : "")} className={`mt-2 ${quiet}`}>
          {total !== undefined ? "Change the total" : "Set a total"}
        </button>
      )}
      {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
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
function AddComponent({ thread }: { thread: string }) {
  const save = useMutation(api.viewer.saveComponent);
  const { busy, error, attempt } = useAttempt();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ComponentKind>("purchase");
  const [title, setTitle] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (title.trim() && (await attempt(() => save({ thread, kind, title })))) {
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
