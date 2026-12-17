import type { ReactNode } from "react";

/** Small pieces the dashboard pages share. */

/** A pill button with an outline: the everyday button. */
export const button = "rounded-full border border-line bg-card px-4 py-1.5 text-sm font-semibold hover:bg-foreground/5 disabled:opacity-50";
/** The black pill for the one thing a form or row is for: Save, Done, Send. */
export const primaryButton = "rounded-full bg-foreground px-4 py-1.5 text-sm font-semibold text-background hover:bg-foreground/85 disabled:opacity-40";
/** A round button holding one icon, outlined, as in the top bar. */
export const roundButton =
  "inline-grid size-9 shrink-0 place-items-center rounded-full border border-line bg-card text-foreground/70 hover:bg-foreground/5 hover:text-foreground";

/** A pill in a row of choices: black when it is the one chosen. */
export const chip = (on: boolean) =>
  `rounded-full px-3.5 py-1.5 text-sm font-semibold ${on ? "bg-foreground text-background" : "border border-line bg-card text-foreground/70 hover:text-foreground"}`;

/**
 * What a project is called on the page. It is a request and whatever has
 * gathered under it, so "project" says too much; the name is kept here, in
 * one place, until a better one is settled.
 */
export const THREAD = { one: "Thread", many: "Threads" } as const;

/** The foot of a page that pins its own box to write in: it stays at the bottom of the screen, over what scrolls under it. */
export const pinnedFoot =
  "sticky bottom-0 z-20 -mx-6 bg-background/95 px-6 pt-3 pb-[max(1rem,calc(env(safe-area-inset-bottom)+0.5rem))] backdrop-blur max-lg:-mx-4 max-lg:px-4";

/** A white card on the grey desk. */
export const card = "rounded-xl border border-line bg-card";

/** A done box's look: the same grey tick for a task or an event, however it got ticked. */
export const doneBox = (done: boolean) => `size-4 shrink-0 ${done ? "accent-neutral-500" : ""}`;

/**
 * A section of a page: its name in bold over what it holds, which sits on a
 * white card unless it is `bare` and brings cards of its own.
 */
export function Panel({ title, note, bare, children }: { title: string; note?: ReactNode; bare?: boolean; children: ReactNode }) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-bold tracking-[-0.01em]">{title}</h2>
        {note ? <div className="text-sm font-medium text-muted">{note}</div> : null}
      </div>
      <div className={bare ? "mt-3" : `mt-3 p-5 ${card}`}>{children}</div>
    </section>
  );
}

/** The colours a project's dots and icons come in. */
const TONES = ["var(--tag-orange)", "var(--tag-green)", "var(--tag-blue)", "var(--tag-yellow)", "var(--tag-pink)", "var(--tag-violet)"];

/**
 * A project's colour, or an area's: picked from its name, so the same project
 * always has the same one wherever it shows. Things that belong to neither are ink.
 */
export function toneOf(name: string | null | undefined): string {
  if (!name) return "var(--foreground)";
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length];
}

/** The small round dot that carries a project's colour, level with the first line beside it. */
export function Dot({ tone, className = "" }: { tone: string; className?: string }) {
  return <span aria-hidden className={`mt-[0.45em] size-2 shrink-0 rounded-full ${className}`} style={{ backgroundColor: tone }} />;
}

export const Quiet = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted">{children}</p>;

/** A stored day such as 2026-11-27, shown as "Fri, Nov 27" whatever zone the browser is in. */
export function showDay(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

/** A stored day written out, such as "Monday, November 30", for a heading. */
export function showLongDay(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
}

/** How far a day is from today: "today", "tomorrow", "in 12 days", "3 days ago". */
export function fromToday(date: string): string {
  const today = new Date();
  const noon = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12).getTime();
  const days = Math.round((new Date(`${date}T12:00:00`).getTime() - noon) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

/** How a project ends, in words, for its tag and the choice on its page. */
export const FINISHES = {
  tasks: { label: "ends when done", choice: "When its tasks are done" },
  date: { label: "ends on a date", choice: "On a date" },
  ongoing: { label: "ongoing", choice: "Never: it is ongoing" },
} as const;

/** An amount of money in dollars, with cents only when there are some. */
export function showMoney(amount: number): string {
  return amount.toLocaleString(undefined, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

/** What each stage of a project that ends on a date is called, and its tag's look. */
export const PLAN_STAGES = {
  intention: { label: "intention", tag: undefined },
  planning: { label: "planning", tag: undefined },
  set: { label: "all set", tag: "on_track" },
  happened: { label: "happened", tag: undefined },
} as const;

export function showTime(at: string): string {
  return new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/**
 * When something last moved, as short as a list row needs: the time today,
 * "Yesterday", the weekday within the week, and the date before that.
 */
export function showWhen(at: string, now = Date.now()): string {
  const then = new Date(at);
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const days = Math.ceil((midnight.getTime() - then.getTime()) / 86_400_000);
  if (days <= 0) return then.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (days === 1) return "Yesterday";
  if (days < 7) return then.toLocaleDateString(undefined, { weekday: "short" });
  return then.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** A clock time such as 15:00, shown as "3:00 PM" or "15:00" as the browser's language prefers. */
export function showClock(time: string): string {
  const [hour, minute] = time.split(":").map(Number);
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export const words = (value: string) => value.replaceAll("_", " ");

/** "no status update in 9 days", or nothing when the project is not stale. */
export function staleNote(project: { stale: boolean; daysSinceStatus?: number }): string | undefined {
  if (!project.stale) return undefined;
  return project.daysSinceStatus === undefined ? "no status update yet" : `no status update in ${project.daysSinceStatus} days`;
}

const HEALTH_STYLE: Record<string, string> = {
  on_track: "bg-green-600/10 text-green-800 dark:text-green-300",
  at_risk: "bg-orange-500/15 text-orange-800 dark:text-orange-300",
  blocked: "bg-red-600/10 text-red-700 dark:text-red-300",
};

/** A small pill: a project's health in its colour, anything else in grey. */
export function Tag({ kind, children }: { kind?: string; children: ReactNode }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${(kind && HEALTH_STYLE[kind]) || "bg-foreground/[0.06] text-foreground/70"}`}>
      {children}
    </span>
  );
}

/** What a failed save says. Convex refusals carry a message written for a person. */
export function problem(error: unknown): string {
  const data = (error as { data?: { message?: unknown } } | undefined)?.data;
  return typeof data?.message === "string" ? data.message : "That did not save. Try again.";
}

/** How far ahead a reminder can be set, in minutes. The standard is 15. */
export const REMIND_CHOICES = [0, 5, 10, 15, 30, 60, 120, 1440] as const;

/** "15 minutes before", "1 hour before", "at the time", or "no reminder". */
export function showRemind(minutes: number | null): string {
  if (minutes === null) return "no reminder";
  if (minutes === 0) return "at the time";
  if (minutes % 1440 === 0) return minutes === 1440 ? "1 day before" : `${minutes / 1440} days before`;
  if (minutes % 60 === 0) return minutes === 60 ? "1 hour before" : `${minutes / 60} hours before`;
  return `${minutes} minute${minutes === 1 ? "" : "s"} before`;
}

/**
 * The reminder choice in an edit form. Its value is the select's text: minutes,
 * or "none". A value set elsewhere that is not one of the choices stays listed.
 */
export function ReminderField({ value, onChange, className }: { value: string; onChange: (value: string) => void; className: string }) {
  const choices: number[] = [...REMIND_CHOICES];
  if (value !== "none" && !choices.includes(Number(value))) choices.push(Number(value));
  choices.sort((a, b) => a - b);
  return (
    <label className="block text-sm">
      Reminder
      <select value={value} onChange={(event) => onChange(event.target.value)} className={`mt-1 ${className}`}>
        <option value="none">No reminder</option>
        {choices.map((minutes) => (
          <option key={minutes} value={String(minutes)}>
            {sentence(showRemind(minutes))}
          </option>
        ))}
      </select>
    </label>
  );
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A form's reminder text back to what is saved: minutes, or null for none. */
export const remindValue = (value: string): number | null => (value === "none" ? null : Number(value));
/** What a reminder looks like in a form's select. */
export const remindText = (minutes: number | null): string => (minutes === null ? "none" : String(minutes));
