"use client";

import { ArrowSquareOut, Check, X } from "@phosphor-icons/react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { itemHref } from "./item-href";
import { button, card, Dot, fromToday, Panel, primaryButton, problem, Quiet, roundButton, showDay, showTime, toneOf } from "./parts";
import { useState, type ReactNode } from "react";
import { useNow } from "./use-now";

/**
 * The top of Home: what needs the owner, so a glance says whether anything
 * does. What a pass or a chat flagged comes first, each line with links to
 * where it came from (the email, the calendar event, the record) and buttons
 * to tick it off or dismiss it. Then each component that is waiting on them,
 * with its question and the answers to press. Then a plan within two weeks of its date with
 * things still to arrange, a project in trouble, the projects gone
 * quiet as one line, a pass that failed and the mini not answering.
 */
export function NeedsYou() {
  const data = useQuery(api.viewer.needsYou, { now: useNow() });
  const resolve = useMutation(api.viewer.resolveFlag);
  if (!data) return null;
  return (
    <Panel title="Needs you" note={data.items.length > 0 ? `${data.items.length} open` : undefined} bare>
      {data.items.length === 0 ? (
        <Quiet>Nothing needs you right now.</Quiet>
      ) : (
        <ul className="space-y-2.5">
          {data.items.map((item) => {
            if (item.kind === "flag") {
              const href = item.about ? itemHref(item.about.type, item.about.id) : undefined;
              const close = (status: "done" | "dismissed") => void resolve({ id: item.id as Id<"flags">, status });
              return (
                <Item key={item.id} tone={toneOf(item.about?.type === "project" ? item.about.id : undefined)}>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{item.title}</p>
                    {item.detail ? <p className="mt-0.5 text-sm text-muted">{item.detail}</p> : null}
                    {href || item.links.length > 0 ? (
                      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                        {href && item.about ? (
                          <Link href={href} scroll={false} className="underline underline-offset-2">
                            {item.about.title}
                          </Link>
                        ) : null}
                        {item.links.map((link) => (
                          <a key={link.url} href={link.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                            {link.label}
                            <ArrowSquareOut aria-hidden size="0.9em" className="ml-0.5 inline-block align-[-0.1em] text-foreground/60" />
                          </a>
                        ))}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2 self-center">
                    <button
                      type="button"
                      onClick={() => close("dismissed")}
                      className={roundButton}
                      aria-label={`Dismiss: ${item.title}`}
                      title="Dismiss"
                    >
                      <X aria-hidden size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => close("done")}
                      className={`inline-flex items-center gap-1.5 ${primaryButton}`}
                      aria-label={`Done: ${item.title}`}
                      title="Done"
                    >
                      <Check aria-hidden size={14} weight="bold" />
                      <span className="max-sm:hidden">Done</span>
                    </button>
                  </div>
                </Item>
              );
            }
            if (item.kind === "component") return <Waiting key={`component:${item.id}`} item={item} />;
            if (item.kind === "plan_due") {
              return (
                <Item key={`plan:${item.slug}`} tone={toneOf(item.slug)}>
                  <div className="min-w-0 flex-1">
                  <Link href={`/projects/${item.slug}`} className="font-semibold underline-offset-2 hover:underline">
                    {item.title}
                  </Link>{" "}
                  is {fromToday(item.date)}
                  <span className="text-muted"> · {showDay(item.date)}</span>
                  <p className="mt-1 text-sm text-muted">
                    {item.open === 1 ? "One thing is" : `${item.open} things are`} still to arrange.
                  </p>
                  </div>
                </Item>
              );
            }
            if (item.kind === "project_health") {
              return (
                <Item key={`health:${item.slug}`} tone={toneOf(item.slug)}>
                  <div className="min-w-0 flex-1">
                  <Link href={`/projects/${item.slug}`} className="font-semibold underline-offset-2 hover:underline">
                    {item.title}
                  </Link>{" "}
                  is {item.health === "blocked" ? "blocked" : "at risk"}
                  {item.since ? <span className="text-muted"> · since {showTime(item.since)}</span> : null}
                  {item.note ? <p className="mt-1 line-clamp-2 text-sm text-muted">{item.note}</p> : null}
                  </div>
                </Item>
              );
            }
            if (item.kind === "projects_quiet") {
              const more = item.count - item.titles.length;
              return (
                <Item key="quiet">
                  <div className="min-w-0 flex-1">
                  <Link href="/projects" className="font-semibold underline-offset-2 hover:underline">
                    {item.count === 1 ? "A project has" : `${item.count} projects have`} gone quiet
                  </Link>
                  <p className="mt-1 text-sm text-muted">
                    {item.titles.join(", ")}
                    {more > 0 ? ` and ${more} more` : ""}: no status report lately.
                  </p>
                  </div>
                </Item>
              );
            }
            if (item.kind === "pass_failed") {
              return (
                <Item key="pass" tone="var(--tag-orange)">
                  <div className="min-w-0 flex-1">
                  <Link href="/activity" className="font-semibold underline-offset-2 hover:underline">
                    The {item.pass ? `${item.pass} ` : ""}ingestion pass failed
                  </Link>
                  <span className="text-muted"> · {showTime(item.at)}</span>
                  {item.note ? <p className="mt-1 line-clamp-2 text-sm text-muted">{item.note}</p> : null}
                  </div>
                </Item>
              );
            }
            return (
              <Item key="mini" tone="var(--tag-orange)">
                <div className="min-w-0 flex-1">
                  <span className="font-semibold">The Mac mini has not checked in</span>
                  <span className="text-muted"> · since {showTime(item.since)}</span>
                  <p className="mt-1 text-sm text-muted">Chats wait until it is back.</p>
                </div>
              </Item>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

type WaitingItem = Extract<NonNullable<ReturnType<typeof useQuery<typeof api.viewer.needsYou>>>["items"][number], { kind: "component" }>;

/**
 * A component waiting on the owner. A question with a few answers is settled
 * here in one press; anything else opens the component on its page.
 */
function Waiting({ item }: { item: WaitingItem }) {
  const answer = useMutation(api.viewerChat.answerAsk);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const href = `/projects/${item.slug}#component-${item.id}`;

  async function say(choice: string) {
    setBusy(true);
    setError(undefined);
    try {
      await answer({ id: item.id, answer: choice });
    } catch (caught) {
      setError(problem(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Item tone={toneOf(item.slug)}>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{item.question ?? (item.ready === "draft" ? `A draft is ready: ${item.title}` : `Options are ready: ${item.title}`)}</p>
        <p className="mt-0.5 text-sm text-muted">
          {item.question ? `${item.title} · ` : ""}
          <Link href={href} className="underline underline-offset-2">
            {item.project}
          </Link>
        </p>
        {item.question && item.choices.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {item.choices.map((choice) => (
              <button key={choice} type="button" disabled={busy} onClick={() => say(choice)} className={button}>
                {choice}
              </button>
            ))}
          </div>
        ) : null}
        {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
      </div>
      <Link href={href} className={`shrink-0 self-center ${item.question && item.choices.length > 0 ? button : primaryButton}`}>
        {item.question ? (item.choices.length > 0 ? "Open" : "Answer") : "Look"}
      </Link>
    </Item>
  );
}

/** One thing that needs the owner, on its own card, with its project's dot level with the first line. */
function Item({ tone, children }: { tone?: string; children: ReactNode }) {
  return (
    <li className={`flex items-start gap-3.5 py-4 pr-4 pl-5 ${card}`}>
      <Dot tone={tone ?? "var(--foreground)"} />
      {children}
    </li>
  );
}
