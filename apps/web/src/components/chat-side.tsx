"use client";

import { CaretLeft, List, Plus } from "@phosphor-icons/react";
import { api } from "@convex/_generated/api";
import type { EntityType } from "@skippy/shared";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { NewChatBox } from "./capture";
import { ChatBox, Messages, replyIsComing, type Chat } from "./chat-thread";
import { ItemChat } from "./chats-about";
import { chatHref, itemHref } from "./item-href";
import { card, Dot, problem, Quiet, roundButton, showTime, showWhen, toneOf } from "./parts";
import { Loading } from "./loading-screen";

/**
 * The chat beside every page: a sidebar on a wide screen, and on a phone the
 * pane to the right of the page, a swipe away. On most pages it lists the
 * chats started on Home, newest first, over a box that starts a new one (or
 * captures, or holds). On a project's page it is that project's one chat.
 * Any chat can be opened in it by adding `?chat=<id>` to the address; Back
 * takes the address off again. Starting a chat opens it here.
 */

/** The record whose one chat the side shows instead of the list, such as a project. */
export type ChatAbout = { type: EntityType; id: string };

const linkQuiet = "font-medium text-muted underline underline-offset-2 hover:text-foreground";
/** The foot the box sits in: clear of a phone's home bar, and as far off the bottom as the top bar is off the top on a wide screen. */
const foot = "shrink-0 px-4 pt-2 pb-[max(1rem,calc(env(safe-area-inset-bottom)+0.5rem))] lg:px-6 lg:pb-6";

export function ChatSide({
  about,
  pageLabel,
  onToPage,
  onToPages,
  newSignal,
}: {
  about?: ChatAbout;
  pageLabel: string;
  onToPage: () => void;
  onToPages: () => void;
  /** Goes up each time the page's + button asks for a new chat. */
  newSignal?: number;
}) {
  const params = useSearchParams();
  const id = params.get("chat");
  const path = usePathname();
  const router = useRouter();
  const [focus, setFocus] = useState(0);

  /** The address without the open chat, keeping anything else in it, such as an open task. */
  const withoutChat = () => {
    const rest = new URLSearchParams(params.toString());
    rest.delete("chat");
    const query = rest.toString();
    return query ? `${path}?${query}` : path;
  };
  const back = () => router.replace(withoutChat(), { scroll: false });
  const newChat = () => {
    if (id) router.replace(withoutChat(), { scroll: false });
    setFocus((count) => count + 1);
  };

  // The page's + button: the chat pane comes in with a fresh box to write in, closing any open chat.
  useEffect(() => {
    if (newSignal && id) back();
    // Only when the signal moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newSignal]);

  const label = about ? "Chat" : "Chats";
  const bar = (left: ReactNode, right?: ReactNode) => (
    <PaneBar on="chat" pageLabel={pageLabel} chatLabel={label} onPage={onToPage} onChat={() => undefined} left={left} right={right} />
  );
  const pages = (
    <PaneButton label="Pages" onClick={onToPages}>
      <List aria-hidden size={18} />
    </PaneButton>
  );
  const newRound = about ? undefined : (
    <PaneButton label="Start a new chat" onClick={newChat}>
      <Plus aria-hidden size={18} />
    </PaneButton>
  );

  if (id) {
    const backLabel = about ? "Project chat" : "All chats";
    return (
      <Frame
        phone={bar(
          <PaneButton label={`Back to ${backLabel.toLowerCase()}`} onClick={back}>
            <CaretLeft aria-hidden size={18} />
          </PaneButton>,
          newRound,
        )}
        wide={<SideHeader left={<BackLink onClick={back}>{backLabel}</BackLink>} right={about ? undefined : <NewChatButton onClick={newChat} />} />}
      >
        <OpenChat key={id} id={id} />
      </Frame>
    );
  }
  if (about) {
    return (
      <Frame phone={bar(pages)} wide={<SideHeader left={<Title>Chat</Title>} />}>
        <ItemChat type={about.type} id={about.id} side placeholder="Ask about this project" />
      </Frame>
    );
  }
  return (
    <Frame phone={bar(pages, newRound)} wide={<SideHeader left={<Title>Chats</Title>} right={<NewChatButton onClick={newChat} />} />}>
      <ChatList />
      <div className={foot}>
        <NewChatBox focusSignal={focus + (newSignal ?? 0)} />
      </div>
    </Frame>
  );
}

/** The side's two headers, one for each size of screen, over whatever it shows. */
function Frame({ phone, wide, children }: { phone: ReactNode; wide: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-line bg-card lg:hidden">{phone}</div>
      <div className="hidden h-[4.5rem] shrink-0 border-b border-line bg-card lg:block">{wide}</div>
      {children}
    </div>
  );
}

/** The sidebar's header on a wide screen. Its frame is as tall as the top bar, border and all, so the two lines meet. */
function SideHeader({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex h-full items-center justify-between gap-3 px-6">
      {left}
      {right}
    </div>
  );
}

function Title({ children }: { children: ReactNode }) {
  return <h2 className="text-lg font-bold tracking-[-0.01em]">{children}</h2>;
}

function BackLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="-mx-1 flex items-center gap-1 rounded-md px-1 py-2 text-[0.9375rem] font-semibold text-foreground/70 hover:text-foreground">
      <CaretLeft aria-hidden size={18} className="shrink-0" />
      {children}
    </button>
  );
}

function NewChatButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Start a new chat"
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-card px-3.5 py-1.5 text-sm font-semibold hover:bg-foreground/5"
    >
      <Plus aria-hidden size={16} />
      New chat
    </button>
  );
}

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

/** The chats started on Home, newest first, each with a line of its latest words. */
function ChatList() {
  const data = useQuery(api.viewerChat.chats, { limit: 30 });
  if (data === undefined) {
    return (
      <div className="flex-1 px-6 py-4">
        <Loading />
      </div>
    );
  }
  if (data.chats.length === 0) {
    return (
      <div className="flex-1 px-6 py-4">
        <Quiet>No chats yet. Write below to start one.</Quiet>
      </div>
    );
  }
  return (
    <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-y-contain p-4">
      {data.chats.map((chat) => {
        const record = chat.scope.kind === "item" ? chat.scope.record : undefined;
        return (
          <li key={chat.id}>
            <Link href={chatHref(chat.id)} scroll={false} className={`flex items-start gap-3 px-4 py-3 hover:border-foreground/25 ${card}`}>
              <Dot tone={toneOf(record?.type === "project" ? record.id : undefined)} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-3">
                  <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold">{chat.title}</span>
                  <span className="shrink-0 text-xs font-medium text-muted">{showWhen(chat.updatedAt)}</span>
                </span>
                {record || chat.preview ? (
                  <span className="mt-0.5 block truncate text-sm text-muted">
                    {record ? <span className="font-medium text-foreground/70">{record.type === "project" ? record.id : record.title}</span> : null}
                    {record && chat.preview ? " · " : null}
                    {chat.preview}
                  </span>
                ) : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function OpenChat({ id }: { id: string }) {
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
      <div className="flex shrink-0 items-start gap-3 border-b border-line px-6 py-3">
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
      <div className={foot}>
        <ChatBox chat={chat} placeholder="Reply to Skippy" />
      </div>
    </>
  );
}
