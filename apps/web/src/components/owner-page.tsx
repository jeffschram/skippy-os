"use client";

import { SignInButton, SignOutButton, UserButton, useAuth } from "@clerk/nextjs";
import { api } from "@convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChatSide, PaneBar, PaneLink, type ChatAbout } from "./chat-side";
import { ItemDetails } from "./item-details";
import { ServiceWorker } from "./notifications";
import { button } from "./parts";
import { TaskDetails } from "./task-details";

/**
 * The frame every page of the dashboard sits in. Signed out, it is a wall with
 * a sign-in button. Signed in as the owner, it shows the page with its chat
 * beside it (`chat-side.tsx`), and mounts the details views that open over
 * any page. Signed in as anyone else, it shows nothing.
 *
 * The wall is a courtesy. What keeps the data private is that every Convex
 * function checks the sign-in and answers the owner only.
 */


const NAV = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Projects" },
  { href: "/agenda", label: "Agenda" },
  { href: "/memory", label: "Memory" },
  { href: "/activity", label: "Activity" },
  { href: "/settings", label: "Settings" },
];

/**
 * `wide` is for list pages; reading pages use the narrower column. `chat` is
 * the record whose one chat goes beside the page in place of the chat list,
 * as a project's page has.
 */
export function OwnerPage({ wide, chat, children }: { wide?: boolean; chat?: ChatAbout; children: ReactNode }) {
  const clerk = useAuth();
  const convex = useConvexAuth();

  if (!clerk.isLoaded) return <Wall>Loading…</Wall>;
  if (!clerk.isSignedIn) {
    return (
      <Wall>
        <p>Sign in to see your dashboard.</p>
        <SignInButton>
          <button type="button" className={`mt-6 ${button}`}>
            Sign in
          </button>
        </SignInButton>
      </Wall>
    );
  }
  if (convex.isLoading) return <Wall>Loading…</Wall>;
  if (!convex.isAuthenticated) {
    return (
      <Wall>
        <p>You are signed in, but Skippy OS could not confirm that with its database. Sign out and sign in again.</p>
        <SignOut />
      </Wall>
    );
  }
  return (
    <ForOwner wide={wide} chat={chat}>
      {children}
    </ForOwner>
  );
}

function ForOwner({ wide, chat, children }: { wide?: boolean; chat?: ChatAbout; children: ReactNode }) {
  const me = useQuery(api.viewer.me);
  if (me === undefined) return <Wall>Loading…</Wall>;
  if (me.viewer !== "owner") {
    return (
      <Wall>
        <p>This account cannot open Skippy OS. It has one owner, and this account is not it.</p>
        <SignOut />
      </Wall>
    );
  }
  return (
    <>
      <Panes wide={wide} chat={chat}>
        {children}
      </Panes>
      <ServiceWorker />
      <TaskDetails />
      <ItemDetails />
    </>
  );
}

/** The panes of the row on a phone, left to right. */
type Pane = "pages" | "page" | "chat";

/** How dark the page gets beside the open sheet of pages. */
const DARKEST = 0.55;

/**
 * Every page has the same three panes. On a wide screen (1024 pixels and up)
 * the pages are in the top bar and the chat is a sidebar on the right, the
 * page's column centred in the room left. The page and the chat together are
 * at most 1440 pixels wide, centred, so a wider screen has the same room
 * before the page as after the chat; the chat stays put as the page scrolls. Narrower, the three sit side by
 * side in one sideways scroller that snaps to each: the pages in a sheet on
 * the left, the page in the middle, where it opens, and the chat on the
 * right, each a swipe away. The page and the chat scroll up and down in
 * scrollers of their own, so the browser locks each swipe to one direction
 * and reading never drags a pane in. A bar at the top of each pane names it
 * and links to the panes beside, for anyone who does not swipe.
 *
 * Opening a chat (`?chat=`) brings the chat pane in. The page darkens with
 * the sheet's slide, frame by frame, set straight on the shade so a swipe
 * re-renders nothing. While the keyboard is up the row shrinks to the part of
 * the screen it leaves, so the chat's box stays above it.
 */
function Panes({ wide, chat, children }: { wide?: boolean; chat?: ChatAbout; children: ReactNode }) {
  const path = usePathname();
  const chatId = useSearchParams().get("chat");
  const rail = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<Pane>("page");

  function go(pane: Pane, smooth = true) {
    const left = pane === "pages" ? 0 : pane === "page" ? page.current?.offsetLeft : side.current?.offsetLeft;
    if (rail.current && left !== undefined) rail.current.scrollTo({ left, behavior: smooth ? "smooth" : "instant" });
  }

  // Start on the page, or on the chat when one is being opened, before anything is painted.
  useLayoutEffect(() => {
    go(chatId ? "chat" : "page", false);
    // Only where the row starts; later chats are brought in below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A chat opened from the page, or just started, slides into view.
  useEffect(() => {
    if (chatId) go("chat");
  }, [chatId]);

  // While the keyboard is up, the row takes only the part of the screen left above it.
  useEffect(() => {
    const screen = window.visualViewport;
    const element = rail.current;
    if (!screen || !element) return;
    const fit = () => {
      const narrow = window.innerWidth < 1024;
      element.style.top = narrow ? `${screen.offsetTop}px` : "";
      element.style.height = narrow ? `${screen.height}px` : "";
      element.style.bottom = narrow ? "auto" : "";
    };
    fit();
    screen.addEventListener("resize", fit);
    screen.addEventListener("scroll", fit);
    return () => {
      screen.removeEventListener("resize", fit);
      screen.removeEventListener("scroll", fit);
    };
  }, []);

  function moved() {
    const left = rail.current?.scrollLeft ?? 0;
    const pageAt = page.current?.offsetLeft ?? 0;
    const sideAt = side.current?.offsetLeft ?? pageAt;
    const shown = pageAt > 0 ? Math.min(Math.max(1 - left / pageAt, 0), 1) : 0;
    if (shade.current) shade.current.style.opacity = String(shown * DARKEST);
    setAt(left < pageAt / 2 ? "pages" : left < (pageAt + sideAt) / 2 ? "page" : "chat");
  }

  const here = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const pageLabel = path.startsWith("/projects/") ? "Project" : (NAV.find((item) => here(item.href))?.label ?? "Skippy OS");
  return (
    <div
      ref={rail}
      onScroll={moved}
      className="max-lg:fixed max-lg:inset-0 max-lg:flex max-lg:snap-x max-lg:snap-mandatory max-lg:overflow-x-auto max-lg:overflow-y-hidden max-lg:overscroll-x-none [scrollbar-width:none] lg:mx-auto lg:flex lg:max-w-[1440px] lg:items-start [&::-webkit-scrollbar]:hidden"
    >
      <nav
        aria-label="Pages"
        className="flex h-full w-[80vw] max-w-80 shrink-0 snap-start snap-always flex-col overflow-y-auto overscroll-y-contain border-r border-foreground/15 px-6 pt-[max(2rem,calc(env(safe-area-inset-top)+1rem))] pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+1rem))] lg:hidden"
      >
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
          <span className="text-xl font-semibold">Skippy OS</span>
          <TestCopy />
        </div>
        <ul className="mt-8">
          {NAV.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={here(item.href) ? "page" : undefined}
                onClick={() => go("page")}
                className={`block py-3 text-lg ${here(item.href) ? "font-semibold" : "text-foreground/70"}`}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-auto pt-6">
          <UserButton />
        </div>
      </nav>
      <div ref={page} className="max-lg:relative max-lg:h-full max-lg:w-screen max-lg:shrink-0 max-lg:snap-start max-lg:snap-always lg:min-w-0 lg:flex-1">
        <div key={path} className="max-lg:h-full max-lg:overflow-x-hidden max-lg:overflow-y-auto max-lg:overscroll-y-contain">
          <div className="sticky top-0 z-30 border-b border-foreground/15 bg-background pt-[env(safe-area-inset-top)] lg:hidden">
            <PaneBar
              at={1}
              title={pageLabel}
              left={
                <PaneLink back onClick={() => go("pages")}>
                  Pages
                </PaneLink>
              }
              right={<PaneLink onClick={() => go("chat")}>{chat ? "Chat" : "Chats"}</PaneLink>}
            />
          </div>
          <div className={`mx-auto w-full px-6 pt-8 pb-16 max-lg:pt-6 max-lg:pb-[max(2rem,calc(env(safe-area-inset-bottom)+1rem))] ${wide ? "max-w-5xl" : "max-w-3xl"}`}>
            <TopBar />
            <main className="mt-10 max-lg:mt-0">{children}</main>
          </div>
        </div>
        <button
          ref={shade}
          type="button"
          aria-label="Close the pages"
          aria-hidden={at !== "pages"}
          tabIndex={at === "pages" ? 0 : -1}
          onClick={() => go("page")}
          style={{ opacity: 0 }}
          className={`absolute inset-0 z-[60] bg-black lg:hidden ${at === "pages" ? "" : "pointer-events-none"}`}
        />
      </div>
      <aside
        ref={side}
        aria-label="Chat"
        className="bg-background max-lg:h-full max-lg:w-screen max-lg:shrink-0 max-lg:snap-start max-lg:snap-always max-lg:pt-[env(safe-area-inset-top)] lg:sticky lg:top-0 lg:h-dvh lg:w-[400px] lg:shrink-0 lg:border-l lg:border-foreground/15 xl:w-[440px] min-[1440px]:border-r"
      >
        <ChatSide about={chat} pageLabel={pageLabel} onToPage={() => go("page")} />
      </aside>
    </div>
  );
}

function TestCopy() {
  if (process.env.NODE_ENV !== "development") return null;
  return (
    <span
      title="This is the test copy on this computer. It has its own data and its own sign-in, and the Mac mini does not answer chats here."
      className="rounded border border-amber-600/60 px-1.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400"
    >
      Test copy
    </span>
  );
}

function SignOut() {
  return (
    <SignOutButton>
      <button type="button" className={`mt-6 ${button}`}>
        Sign out
      </button>
    </SignOutButton>
  );
}

function Wall({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-16">
      <h1 className="text-2xl font-semibold">Skippy OS</h1>
      <div className="mt-3 text-base leading-7">{children}</div>
    </main>
  );
}

/** The name, the pages and the account button, in a row. A narrower screen has the sheet instead. */
function TopBar() {
  const path = usePathname();
  const here = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const look = (href: string) =>
    here(href) ? "font-semibold underline underline-offset-4" : "text-foreground/70 hover:text-foreground";
  return (
    <header className="flex items-start justify-between gap-6 max-lg:hidden">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <Link href="/" className="text-xl font-semibold">
          Skippy OS
        </Link>
        <TestCopy />
        <nav aria-label="Pages" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} aria-current={here(item.href) ? "page" : undefined} className={look(item.href)}>
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
      <UserButton />
    </header>
  );
}
