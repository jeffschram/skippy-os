"use client";

import { Robot } from "@phosphor-icons/react";
import { api } from "@convex/_generated/api";
import type { EntityType } from "@skippy/shared";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { ChatBox, Messages, replyIsComing } from "./chat-thread";
import { chatHref } from "./item-href";
import { problem, Quiet, showTime } from "./parts";
import { Loading } from "./loading-screen";

/**
 * The one chat about a record: a task, an event or anything else that opens in
 * a details window, shown in the window itself, or a project, shown beside
 * its page. It has the same box as every chat. The first message starts the
 * chat; later ones go on the end of it. Only Home has many chats.
 * A task's box also has "Delegate to Skippy": the session works on the task
 * and writes what it finds here as it goes. `delegable` is false for a
 * closed task. `side` is for the chat beside a page (a project's): it fills
 * the side's height, its messages without a border, its box at the foot.
 */
export function ItemChat({
  type,
  id,
  delegable,
  side,
  placeholder,
}: {
  type: EntityType;
  id: string;
  delegable?: boolean;
  side?: boolean;
  placeholder?: string;
}) {
  const data = useQuery(api.viewerChat.itemChat, { type, id });
  const brief = useMutation(api.viewerChat.continueInClaude);
  const delegate = useMutation(api.viewerChat.delegate);
  const [error, setError] = useState<string>();
  if (data === undefined) return <Loading />;
  const { chat, earlier } = data;

  async function handOver() {
    setError(undefined);
    try {
      await delegate({ taskId: id });
    } catch (caught) {
      setError(problem(caught));
    }
  }

  async function continueInClaude() {
    if (!chat) return;
    setError(undefined);
    try {
      await brief({ chatId: chat.id });
    } catch (caught) {
      setError(problem(caught));
    }
  }

  if (side) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {chat ? (
          <Messages chat={chat} boxed plain />
        ) : (
          <div className="flex-1 px-6 py-4">
            <Quiet>Nothing said here yet. Ask below.</Quiet>
          </div>
        )}
        <div className="shrink-0 space-y-2 px-4 pt-2 pb-[max(1rem,calc(env(safe-area-inset-bottom)+0.5rem))] lg:px-6 lg:pb-6">
          {chat ? (
            <p className="px-1 text-sm">
              <button type="button" disabled={replyIsComing(chat)} onClick={continueInClaude} className="text-foreground/60 underline underline-offset-2 disabled:opacity-40">
                Continue in Claude
              </button>
            </p>
          ) : null}
          {error ? <p className="px-1 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
          <ChatBox chat={chat} about={{ type, id }} placeholder={placeholder} />
          <Earlier chats={earlier} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col justify-end gap-3">
      {chat ? (
        <>
          <Messages chat={chat} boxed />
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <button
              type="button"
              disabled={replyIsComing(chat)}
              onClick={continueInClaude}
              className="text-foreground/60 underline underline-offset-2 disabled:opacity-40"
            >
              Continue in Claude
            </button>
          </p>
          {error ? <p className="text-sm text-red-700 dark:text-red-300">{error}</p> : null}
        </>
      ) : null}
      <ChatBox
        chat={chat}
        about={{ type, id }}
        tools={
          type === "task"
            ? (busy) => (
                <button
                  type="button"
                  disabled={busy || !delegable}
                  onClick={handOver}
                  title={delegable ? "Skippy works on the task and reports here as it goes" : "Reopen the task to hand it over"}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-foreground/20 px-3 text-sm text-foreground/80 hover:bg-foreground/5 hover:text-foreground disabled:opacity-40 sm:h-9"
                >
                  <Robot aria-hidden size={16} />
                  Delegate to Skippy
                </button>
              )
            : undefined
        }
      />
      <Earlier chats={earlier} />
    </div>
  );
}

/** Chats about the record from before it had only one, folded away. Each opens on a page of its own. */
function Earlier({ chats }: { chats: { id: string; title: string; updatedAt: string }[] }) {
  if (chats.length === 0) return null;
  return (
    <details className="px-1">
      <summary className="cursor-pointer text-sm text-foreground/60">Earlier chats about this</summary>
      <ul className="mt-2 space-y-1.5">
        {chats.map((old) => (
          <li key={old.id} className="flex flex-wrap items-baseline gap-x-3">
            <Link href={chatHref(old.id)} scroll={false} className="text-sm underline-offset-2 hover:underline">
              {old.title}
            </Link>
            <span className="text-xs text-foreground/60">{showTime(old.updatedAt)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
