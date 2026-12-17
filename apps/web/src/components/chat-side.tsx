"use client";

import { api } from "@convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ChatBox, Messages, replyIsComing, type Chat } from "./chat-thread";
import { chatHref, itemHref } from "./item-href";
import { card, Dot, problem, Quiet, roundButton, showTime, showWhen, toneOf } from "./parts";
import { Loading } from "./loading-screen";

/**
 * What is left of the chat that used to sit beside every page: the bar at the
 * top of a page on a phone, and one older chat opened at `/chat/<id>`. New
 * asks start a Thread from Home, and a Thread's exchange is at the foot of its
 * page; the chats from before are listed, folded, at the bottom of Home.
 */

const linkQuiet = "font-medium text-muted underline underline-offset-2 hover:text-foreground";

/** A round button in the pane bar, holding one icon. */
export function PaneButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={`${roundButton} size-10`}>
      {children}
    </button>
  );
}

/**
 * The bar at the top of each pane on a phone: a round button on each side and,
 * between them, a switch between the page and its chat, with the one showing
 * in black. The sheet of pages is a swipe to the left of the page, or the
 * button with three lines. The switch and buttons are there for anyone who does not swipe.
 */
export function PaneBar({
  on,
  pageLabel,
  chatLabel,
  onPage,
  onChat,
  left,
  right,
}: {
  on: "page" | "chat";
  pageLabel: string;
  /** Left out on a page with no chat beside it: the bar then only names the page. */
  chatLabel?: string;
  onPage: () => void;
  onChat: () => void;
  left?: ReactNode;
  right?: ReactNode;
}) {
  const side = (name: "page" | "chat", text: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      aria-current={on === name ? "page" : undefined}
      className={`min-w-0 truncate rounded-full px-4 py-1.5 text-[0.9375rem] font-semibold ${on === name ? "bg-foreground text-background" : "text-foreground/70"}`}
    >
      {text}
    </button>
  );
  return (
    <div className="grid h-14 grid-cols-[2.5rem_1fr_2.5rem] items-center gap-3 px-4">
      <div className="flex justify-start">{left}</div>
      <nav aria-label="Panes" className="flex justify-center">
        <div className="button-size inline-flex min-w-0 rounded-full bg-foreground/[0.06] p-0.5">
          {side("page", pageLabel, onPage)}
          {chatLabel ? side("chat", chatLabel, onChat) : null}
        </div>
      </nav>
      <div className="flex justify-end">{right}</div>
    </div>
  );
}

/** The chats started on Home before Threads, newest first, folded away. Shows nothing when there are none. */
export function EarlierChats() {
  const data = useQuery(api.viewerChat.chats, { limit: 30 });
  if (!data || data.chats.length === 0) return null;
  return (
    <details>
      <summary className="cursor-pointer text-sm font-semibold text-muted">Earlier chats · {data.chats.length}</summary>
      <ul className="mt-3 space-y-2">
        {data.chats.map((chat) => (
          <li key={chat.id}>
            <Link href={chatHref(chat.id)} className={`flex items-start gap-3 px-4 py-3 hover:border-foreground/25 ${card}`}>
              <Dot tone="var(--foreground)" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-3">
                  <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">{chat.title}</span>
                  <span className="shrink-0 text-xs font-medium text-muted">{showWhen(chat.updatedAt)}</span>
                </span>
                {chat.preview ? <span className="mt-0.5 block truncate text-sm text-muted">{chat.preview}</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function OpenChat({ id }: { id: string }) {
  const chat = useQuery(api.viewerChat.chat, { id });
  if (chat === undefined) {
    return (
      <div className="flex-1 px-6 py-4">
        <Loading />
      </div>
    );
  }
  if (chat === null) {
    return (
      <div className="flex-1 px-6 py-4">
        <Quiet>There is no chat at that address.</Quiet>
      </div>
    );
  }
  return <Conversation chat={chat} />;
}

/**
 * One chat: what it is about, Continue in Claude and Archive, then the
 * messages, scrolling in their own box, then the box to write in.
 */
function Conversation({ chat }: { chat: Chat }) {
  const brief = useMutation(api.viewerChat.continueInClaude);
  const archive = useMutation(api.viewerChat.archive);
  const [error, setError] = useState<string>();
  const busy = replyIsComing(chat);

  async function attempt(change: () => Promise<unknown>) {
    setError(undefined);
    try {
      await change();
    } catch (caught) {
      setError(problem(caught));
    }
  }

  const record = chat.scope.kind === "item" ? chat.scope.record : undefined;
  const recordHref = record ? itemHref(record.type, record.id) : undefined;
  return (
    <>
      <div className="flex shrink-0 items-start gap-3 border-b border-line pb-3">
        <Dot tone={toneOf(record?.type === "project" ? record.id : undefined)} />
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold">{chat.title}</h3>
          <p className="mt-0.5 text-xs text-muted">
            {record ? (
              <>
                About the {record.type}{" "}
                {recordHref ? (
                  <Link href={recordHref} scroll={false} className="underline underline-offset-2">
                    {record.title}
                  </Link>
                ) : (
                  record.title
                )}
              </>
            ) : (
              "An idea chat"
            )}
            {chat.messages[0] ? ` · started ${showTime(chat.messages[0].at)}` : ""}
            {chat.continuedAt ? ` · continued in Claude ${showTime(chat.continuedAt)}` : ""}
            {chat.state === "archived" ? " · archived" : ""}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {chat.state === "archived" ? (
              <button type="button" onClick={() => attempt(() => archive({ chatId: chat.id, restore: true }))} className={linkQuiet}>
                Bring it back
              </button>
            ) : (
              <>
                <button type="button" disabled={busy} onClick={() => attempt(() => brief({ chatId: chat.id }))} className={`${linkQuiet} disabled:opacity-40`}>
                  Continue in Claude
                </button>
                <button type="button" onClick={() => attempt(() => archive({ chatId: chat.id }))} className={linkQuiet}>
                  Archive
                </button>
              </>
            )}
          </div>
          {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
        </div>
      </div>
      <Messages chat={chat} boxed plain />
      <div className="shrink-0 pt-2 pb-[max(1rem,calc(env(safe-area-inset-bottom)+0.5rem))]">
        <ChatBox chat={chat} placeholder="Reply to Skippy" />
      </div>
    </>
  );
}
