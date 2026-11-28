"use client";

import { ChatCircle, PencilSimple, X } from "@phosphor-icons/react";
import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";

/**
 * The window a task, or anything in Memory or on the Agenda, opens in, over
 * whatever page the owner is on. It is as tall as the screen and no taller:
 * the top row (what it is, Edit, Close) stays put, the record's text scrolls
 * in its own short box, and the chat's messages fill whatever height is left
 * (`ChatSection`), so the window itself scrolls only on a screen too short
 * for even a small chat. The Chat button in the top row shows or hides the
 * chat; on a small screen, where there is not room for both, it swaps the
 * record for the chat.
 */
export function DetailsWindow({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start bg-black/50 sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(event) => event.stopPropagation()}
        className="mx-auto flex h-full w-full max-w-3xl flex-col bg-background p-6 sm:rounded-lg sm:border sm:border-foreground/15"
      >
        {children}
      </div>
    </div>
  );
}

const iconButton = "inline-flex size-10 items-center justify-center rounded-lg border sm:size-9";
const off = "border-foreground/20 text-foreground/70 hover:bg-foreground/5 hover:text-foreground";
const on = "border-foreground bg-foreground text-background hover:bg-foreground/85";

/**
 * A square button in the window's top row that is on or off: Done, Chat,
 * Edit. On, it is filled. `fixed` is for one that shows a state it cannot
 * change, such as an event that is over.
 */
export function ToggleButton({
  active,
  label,
  onClick,
  fixed,
  problem,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  fixed?: boolean;
  problem?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-disabled={fixed || undefined}
      aria-label={label}
      title={problem ?? label}
      onClick={fixed ? undefined : onClick}
      className={`${iconButton} ${active ? on : off} ${fixed ? "cursor-default opacity-60" : ""} ${problem ? "ring-2 ring-red-600" : ""}`}
    >
      {children}
    </button>
  );
}

/** Whether the window's chat is showing, for its Chat button. Set by `WindowLayout`. */
const ChatShown = createContext<{ chat: boolean; setChat: (chat: boolean) => void; small: boolean } | null>(null);

/**
 * The window's buttons at the top right: Chat, when the window has one; Edit,
 * when the record can be edited here, pressed while the form is open; and
 * close. A Done button, where there is one, goes just before these.
 */
export function WindowButtons({ editing, onEdit, onClose }: { editing?: boolean; onEdit?: () => void; onClose: () => void }) {
  const shown = useContext(ChatShown);
  return (
    <>
      {shown ? (
        <ToggleButton active={shown.chat} label={shown.chat ? "Hide the chat" : "Chat"} onClick={() => shown.setChat(!shown.chat)}>
          <ChatCircle aria-hidden size={18} weight={shown.chat ? "fill" : "regular"} />
        </ToggleButton>
      ) : null}
      {onEdit ? (
        <ToggleButton
          active={Boolean(editing)}
          label={editing ? "Stop editing" : "Edit"}
          onClick={() => {
            // On a small screen the form takes the place of the chat.
            if (!editing && shown?.small) shown.setChat(false);
            onEdit();
          }}
        >
          <PencilSimple aria-hidden size={18} weight={editing ? "fill" : "regular"} />
        </ToggleButton>
      ) : null}
      <button type="button" onClick={onClose} aria-label="Close" title="Close" className={`${iconButton} ${off}`}>
        <X aria-hidden size={18} />
      </button>
    </>
  );
}

/** A phone, or a screen too short for the record and a readable chat at once. */
const SMALL_SCREEN = "(max-width: 639px), (max-height: 720px)";

function useSmallScreen(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(SMALL_SCREEN);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => window.matchMedia(SMALL_SCREEN).matches,
    () => false,
  );
}

/** The Details / Chat switch at the top of a project's page. */
export function PaneSwitch({ pane, onPane }: { pane: "details" | "chat"; onPane: (pane: "details" | "chat") => void }) {
  const tab = (value: "details" | "chat", label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={pane === value}
      onClick={() => onPane(value)}
      className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${pane === value ? "bg-background text-foreground shadow-sm" : "text-foreground/60 hover:text-foreground"}`}
    >
      {label}
    </button>
  );
  return (
    <div role="tablist" aria-label="Show" className="flex shrink-0 gap-1 rounded-lg bg-foreground/10 p-1">
      {tab("details", "Details")}
      {tab("chat", "Chat")}
    </div>
  );
}

/**
 * Inside the window: the top row, then the record, its chat, and the rest
 * (files, history). The top row's Chat button shows the chat or hides it. On a
 * wide screen the chat starts shown, under the record; on a small screen it
 * starts hidden, and showing it gives it the whole height in place of the
 * record. Everything stays mounted, so a half-written message or form
 * survives a switch.
 */
export function WindowLayout({ header, record, chat, rest }: { header: ReactNode; record: ReactNode; chat: ReactNode; rest: ReactNode }) {
  const small = useSmallScreen();
  // Until the owner presses Chat, it follows the screen: shown beside a wide record, hidden on a small screen.
  const [picked, setChat] = useState<boolean>();
  const shown = picked ?? !small;
  const showing = small ? (shown ? "chat" : "details") : shown ? undefined : "details";
  return (
    <ChatShown.Provider value={{ chat: shown, setChat, small }}>
      <div className="flex shrink-0 items-center justify-between gap-4 pb-4">{header}</div>
      {/* `data-pane` lets the record's text drop its height limit when the chat is not beside it. */}
      <div data-pane={showing} className="-mx-6 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6">
        <div className={showing === "chat" ? "hidden" : "contents"}>{record}</div>
        <div className={showing === "details" ? "hidden" : "contents"}>{chat}</div>
        <div className={showing === "chat" ? "hidden" : "contents"}>{rest}</div>
      </div>
    </ChatShown.Provider>
  );
}

/** The chat's part of the window: it takes the height the other parts leave, down to a small minimum. */
export function ChatSection({ children }: { children: ReactNode }) {
  return <section className="flex flex-1 flex-col border-t border-foreground/15 pt-4 in-data-[pane=chat]:border-t-0 in-data-[pane=chat]:pt-0">{children}</section>;
}

/**
 * Where the record came from, what it is linked to and its history, folded
 * away under one line that names what is in it. Not shown when there is none.
 */
export function Background({ parts, children }: { parts: string[]; children: ReactNode }) {
  if (parts.length === 0) return null;
  // "Links, source and history": the first word keeps its capital.
  const named = parts.map((part, index) => (index === 0 ? part : part.toLowerCase()));
  const label = named.length === 1 ? named[0] : `${named.slice(0, -1).join(", ")} and ${named.at(-1)}`;
  return (
    <section className="border-t border-foreground/15 pt-4">
      <details>
        <summary className="cursor-pointer text-sm font-medium text-foreground/60">{label}</summary>
        <div className="mt-4 space-y-5">{children}</div>
      </details>
    </section>
  );
}
