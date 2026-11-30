"use client";

import { CaretLeft, CaretRight, ChatCircle, ChatsCircle, Plus } from "@phosphor-icons/react";
import { api } from "@convex/_generated/api";
import type { EntityType } from "@skippy/shared";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { NewChatBox } from "./capture";
import { ChatBox, Messages, replyIsComing, type Chat } from "./chat-thread";
import { ItemChat } from "./chats-about";
import { chatHref, itemHref } from "./item-href";
import { problem, Quiet, showTime, showWhen } from "./parts";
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

const linkQuiet = "text-foreground/60 underline underline-offset-2";
/** The foot the box sits in: clear of a phone's home bar, and as far off the bottom as the top bar is off the top on a wide screen. */
const foot = "shrink-0 px-4 pt-2 pb-[max(1rem,calc(env(safe-area-inset-bottom)+0.5rem))] lg:px-6 lg:pb-6";

export function ChatSide({ about, pageLabel, onToPage }: { about?: ChatAbout; pageLabel: string; onToPage: () => void }) {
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

  const label = about ? "Chat" : "Chats";
  const newButton = about ? undefined : <NewChatButton onClick={newChat} />;

  if (id) {
    return (
      <Frame
        phone={<PaneBar at={2} title={label} left={<PaneLink back onClick={back}>{about ? "Project chat" : "All chats"}</PaneLink>} right={newButton} />}
        wide={<SideHeader left={<PaneLink back onClick={back}>{about ? "Project chat" : "All chats"}</PaneLink>} right={newButton} />}
      >
        <OpenChat key={id} id={id} />
      </Frame>
    );
  }
  if (about) {
    return (
      <Frame
        phone={<PaneBar at={2} title={label} left={<PaneLink back onClick={onToPage}>{pageLabel}</PaneLink>} />}
        wide={<SideHeader left={<Title icon={<ChatCircle aria-hidden size={20} className="text-foreground/60" />}>Chat</Title>} />}
      >
        <ItemChat type={about.type} id={about.id} side placeholder="Ask about this project" />
      </Frame>
    );
  }
  return (
    <Frame
      phone={<PaneBar at={2} title={label} left={<PaneLink back onClick={onToPage}>{pageLabel}</PaneLink>} right={newButton} />}
      wide={<SideHeader left={<Title icon={<ChatsCircle aria-hidden size={20} className="text-foreground/60" />}>Chats</Title>} right={newButton} />}
    >
      <ChatList />
      <div className={foot}>
        <NewChatBox focusSignal={focus} />
      </div>
    </Frame>
  );
}

/** The side's two headers, one for each size of screen, over whatever it shows. */
function Frame({ phone, wide, children }: { phone: ReactNode; wide: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-foreground/15 lg:hidden">{phone}</div>
      <div className="hidden shrink-0 border-b border-foreground/15 lg:block">{wide}</div>
      {children}
    </div>
  );
}

/** The sidebar's header on a wide screen, its row level with the top bar beside it. */
function SideHeader({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex min-h-[4.75rem] items-center justify-between gap-3 px-6 pt-7 pb-3">
      {left}
      {right}
    </div>
  );
}

function Title({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-lg font-semibold">
      {icon}
      {children}
    </h2>
  );
}

function NewChatButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Start a new chat"
      className="button-size inline-flex shrink-0 items-center gap-1.5 rounded-md border border-foreground/20 px-3 py-1.5 text-sm font-medium hover:bg-foreground/5"
    >
      <Plus aria-hidden size={16} />
      <span className="lg:hidden">New</span>
      <span className="max-lg:hidden">New chat</span>
    </button>
  );
}

/**
 * The bar at the top of each pane on a phone: where a swipe right goes on the
 * left, this pane's name over three dots for where it sits in the row, and on
 * the right where a swipe left goes, or the pane's own button. The links are
 * there for anyone who does not swipe.
 */
export function PaneBar({ at, title, left, right }: { at: 0 | 1 | 2; title: string; left?: ReactNode; right?: ReactNode }) {
  return (
    <div className="grid h-14 grid-cols-[6.5rem_1fr_6.5rem] items-center px-4">
      <div className="flex justify-start">{left}</div>
      <div className="flex flex-col items-center gap-1.5">
        <span className="button-size text-[1.0625rem] leading-5 font-semibold">{title}</span>
        <span aria-hidden className="flex items-center gap-1">
          {[0, 1, 2].map((dot) => (
            <span key={dot} className={`h-[5px] rounded-full ${dot === at ? "w-3.5 bg-foreground" : "w-[5px] bg-foreground/20"}`} />
          ))}
        </span>
      </div>
      <div className="flex justify-end">{right}</div>
    </div>
  );
}

/** A link in the pane bar to the pane beside, or back out of an open chat. */
export function PaneLink({ back, onClick, children }: { back?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="button-size -mx-1 flex min-w-0 items-center gap-0.5 rounded-md px-1 py-2 text-[0.9375rem] text-foreground/60 hover:text-foreground">
      {back ? <CaretLeft aria-hidden size={18} className="shrink-0" /> : null}
      <span className="truncate">{children}</span>
      {back ? null : <CaretRight aria-hidden size={18} className="shrink-0" />}
    </button>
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
    <ul className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain py-2">
      {data.chats.map((chat) => {
        const about = chat.scope.kind === "item" && chat.scope.record ? chat.scope.record.title : undefined;
        return (
          <li key={chat.id}>
            <Link href={chatHref(chat.id)} scroll={false} className="block px-6 py-3 hover:bg-foreground/5">
              <span className="flex items-baseline gap-3">
                <span className="min-w-0 flex-1 truncate text-base font-medium">{chat.title}</span>
                <span className="shrink-0 text-xs text-foreground/60">{showWhen(chat.updatedAt)}</span>
              </span>
              {about || chat.preview ? (
                <span className="mt-0.5 block truncate text-sm text-foreground/60">
                  {about ? <span className="font-medium text-foreground/70">{about}</span> : null}
                  {about && chat.preview ? " · " : null}
                  {chat.preview}
                </span>
              ) : null}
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
      <div className="shrink-0 border-b border-foreground/15 px-6 py-3">
        <h3 className="text-base font-semibold">{chat.title}</h3>
        <p className="mt-0.5 text-xs text-foreground/60">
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
      <Messages chat={chat} boxed plain />
      <div className={foot}>
        <ChatBox chat={chat} placeholder="Reply to Skippy" />
      </div>
    </>
  );
}
