"use client";

import { api } from "@convex/_generated/api";
import { useQuery } from "convex/react";
import Link from "next/link";
import { BriefingText } from "./briefing-text";
import { HomeBox } from "./capture";
import { EarlierChats } from "./chat-side";
import { NeedsYou } from "./needs-you";
import { OwnerPage } from "./owner-page";
import { card, Panel, pinnedFoot, Quiet, showDay, showLongDay, showTime } from "./parts";
import { TaskList } from "./tasks";
import { Timeline, timeline, type Entry } from "./timeline";
import { useNow } from "./use-now";
import { Loading } from "./loading-screen";

/**
 * Home: what needs the owner, the day's briefing, today and the next seven
 * days in time order, then the weekly review. Pinned to the foot is the box that
 * asks "What do you need?", which starts a Thread, captures or holds. The inbox and what the passes made are on Activity; the
 * projects have their own page. Each panel is its own live query.
 */

export function Home() {
  return (
    <OwnerPage foot>
      <div className="flex min-h-[calc(100dvh-7.5rem)] flex-col">
        <div className="flex-1 space-y-10 pb-10">
          <NeedsYou />
          <Briefing />
          <Today />
          <Upcoming />
          <WeeklyReview />
          <EarlierChats />
        </div>
        <div className={pinnedFoot}>
          <HomeBox />
        </div>
      </div>
    </OwnerPage>
  );
}

/**
 * The day's note. Shown once one has been written; an older one says which day
 * it is from. With no note for today and a failed last pass, it says why.
 */
function Briefing() {
  const data = useQuery(api.viewer.briefing, { now: useNow() });
  if (!data) return null;
  const briefing = "text" in data ? data : null;
  const problem = "problem" in data ? data.problem : null;
  return (
    <Panel title="Briefing" note={briefing ? `${briefing.by} · ${briefing.isToday ? showTime(briefing.writtenAt) : `from ${showDay(briefing.date)}`}` : undefined}>
      {problem ? (
        <p className="mb-4 rounded-lg bg-red-600/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          Today&apos;s briefing has not been written: the {problem.pass ? `${problem.pass} ` : ""}ingestion pass failed at {showTime(problem.at)}.
          {problem.note ? ` ${problem.note}` : ""}
        </p>
      ) : null}
      {briefing ? (
        <>
          <BriefingText text={briefing.text} className={briefing.isToday ? "" : "text-foreground/70"} />
        </>
      ) : null}
    </Panel>
  );
}

/** This week's review, folded away under the briefing. Shown while it is at most eight days old. */
function WeeklyReview() {
  const review = useQuery(api.viewer.weeklyReview, { now: useNow() });
  if (!review) return null;
  return (
    <details className={`group px-5 py-4 ${card}`}>
      <summary className="cursor-pointer text-lg font-bold tracking-[-0.01em]">
        Weekly review <span className="text-sm font-medium text-muted">· {showDay(review.date)}</span>
      </summary>
      <BriefingText text={review.text} className="mt-4" />
      <p className="mt-3 text-xs text-muted">
        {review.by} · {showTime(review.writtenAt)}
      </p>
    </details>
  );
}

/** What has an id, so Upcoming can leave out what Today already shows. */
const ids = (items: { id: string }[]) => new Set(items.map((item) => item.id));

/** Today's tasks and events in time order, overdue ones first, with waiting tasks that have no date at the bottom. */
function Today() {
  const today = useQuery(api.viewer.today, { now: useNow() });
  if (today === undefined) {
    return (
      <Panel title="Today">
        <Loading />
      </Panel>
    );
  }
  // A waiting task with a date is listed on its day, here or under Upcoming. Only the undated ones are left for the bottom.
  const entries = timeline(today.events, [...today.overdue, ...today.dueToday, ...today.scheduled], today.recurrences);
  const waiting = today.waiting.filter((task) => !task.due && !task.scheduledFor);
  return (
    <Panel title="Today" note={showDay(today.date)} bare>
      {entries.length + waiting.length === 0 ? (
        <Quiet>Nothing needs you today.</Quiet>
      ) : (
        <div className="space-y-6">
          {entries.length > 0 ? <Timeline entries={entries} /> : null}
          {waiting.length > 0 ? (
            <div>
              <h3 className="mb-2 text-[0.9375rem] font-semibold text-foreground/80">Waiting</h3>
              <div className={`p-5 ${card}`}>
                <TaskList tasks={waiting} showProject />
              </div>
            </div>
          ) : null}
        </div>
      )}
    </Panel>
  );
}

/** The seven days after today, one heading a day, each in time order. Leaves out what Today already shows. */
function Upcoming() {
  const now = useNow();
  const today = useQuery(api.viewer.today, { now });
  const data = useQuery(api.viewer.upcoming, { now });
  if (data === undefined || today === undefined) return null;
  const shownEvents = ids(today.events);
  const shownTasks = ids([...today.overdue, ...today.dueToday, ...today.scheduled]);
  const shownRecurrences = ids(today.recurrences);
  const days = new Map<string, Entry[]>();
  const entries = timeline(
    data.events.filter((event) => !shownEvents.has(event.id)),
    data.tasks.filter((task) => !shownTasks.has(task.id)),
    data.recurrences.filter((item) => !shownRecurrences.has(item.id)),
  );
  for (const entry of entries) {
    const date = entry.kind === "event" ? entry.event.start.date : entry.kind === "recurrence" ? entry.item.nextDue : (entry.task.due?.date ?? entry.task.scheduledFor?.date);
    // An event that began before tomorrow and is still running goes under tomorrow.
    const key = date === undefined || date < data.from ? data.from : date;
    days.set(key, [...(days.get(key) ?? []), entry]);
  }
  const keys = [...days.keys()].sort();
  return (
    <Panel
      title="Upcoming"
      bare
      note={
        <Link href="/agenda" className="hover:text-foreground">
          Agenda →
        </Link>
      }
    >
      {keys.length === 0 ? (
        <Quiet>Nothing in the next seven days.</Quiet>
      ) : (
        <div className="space-y-7">
          {keys.map((key) => (
            <div key={key}>
              <h3 className="mb-3 text-[0.9375rem] font-semibold text-foreground/80">{showLongDay(key)}</h3>
              <Timeline entries={days.get(key)!} />
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
