"use client";

import { SignInButton, SignOutButton, UserButton, useAuth } from "@clerk/nextjs";
import { api } from "@convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CaptureDock } from "./capture";
import { ChatWindow } from "./chat-window";
import { ItemDetails } from "./item-details";
import { ServiceWorker } from "./notifications";
import { button } from "./parts";
import { TaskDetails } from "./task-details";

/**
 * The frame every page of the dashboard sits in. Signed out, it is a wall with
 * a sign-in button. Signed in as the owner, it shows the top bar and the page,
 * and mounts the capture input docked at the bottom and the details views
 * that open over any page.
 * Signed in as anyone else, it shows nothing.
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

/** `wide` is for list pages; reading pages use the narrower column. A page with its own input turns the capture `dock` off, as a project page does: its chat has its own box. */
export function OwnerPage({ wide, dock = true, children }: { wide?: boolean; dock?: boolean; children: ReactNode }) {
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
    <ForOwner wide={wide} dock={dock}>
      {children}
    </ForOwner>
  );
}

function ForOwner({ wide, dock, children }: { wide?: boolean; dock: boolean; children: ReactNode }) {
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
    <Sheet>
      <div className={`mx-auto w-full px-6 pt-8 max-sm:pt-[max(2rem,calc(env(safe-area-inset-top)+1rem))] ${dock ? "pb-56" : "pb-8"} ${wide ? "max-w-5xl" : "max-w-3xl"}`}>
        <TopBar />
        <main className="mt-10 max-sm:mt-0">{children}</main>
        <ServiceWorker />
        {dock ? <CaptureDock wide={wide} /> : null}
        <TaskDetails />
        <ItemDetails />
        <ChatWindow />
      </div>
    </Sheet>
  );
}

/**
 * On a phone, the pages live in a sheet to the left of the page, and there is
 * no menu button: a swipe right opens the sheet and a swipe left, or a tap on
 * the page beside it, closes it. It is one sideways scroller that snaps to
 * either end, with the sheet first and the page second. The page scrolls up
 * and down in a scroller of its own inside it, so the browser locks each
 * swipe to one direction and reading never drags the sheet open.
 *
 * The page's half is given a transform, so what is fixed in it (the docked
 * box, the windows) is placed against the page, not the screen, and moves
 * with it. On a wider screen none of this applies: the wrappers fold away and
 * the pages sit in the top bar.
 */
/** How dark the page gets beside the open sheet. */
const DARKEST = 0.55;

function Sheet({ children }: { children: ReactNode }) {
  const path = usePathname();
  const rail = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  // Start closed, on the page, before anything is painted.
  useLayoutEffect(() => {
    if (rail.current && page.current) rail.current.scrollLeft = page.current.offsetLeft;
  }, []);

  function close() {
    if (rail.current && page.current) rail.current.scrollTo({ left: page.current.offsetLeft, behavior: "smooth" });
  }

  // The page darkens with the sheet's slide, frame by frame, set straight on the shade so a swipe re-renders nothing.
  function moved() {
    const width = page.current?.offsetLeft ?? 0;
    const shown = width > 0 ? Math.min(Math.max(1 - (rail.current?.scrollLeft ?? width) / width, 0), 1) : 0;
    if (shade.current) shade.current.style.opacity = String(shown * DARKEST);
    setOpen(shown > 0.5);
  }

  const here = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <div
      ref={rail}
      onScroll={moved}
      className="max-sm:fixed max-sm:inset-0 max-sm:flex max-sm:snap-x max-sm:snap-mandatory max-sm:overflow-x-auto max-sm:overflow-y-hidden max-sm:overscroll-x-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <nav
        aria-label="Pages"
        className="flex h-full w-[80vw] max-w-80 shrink-0 snap-start snap-always flex-col overflow-y-auto overscroll-y-contain border-r border-foreground/15 px-6 pt-[max(2rem,calc(env(safe-area-inset-top)+1rem))] pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+1rem))] sm:hidden"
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
                onClick={close}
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
      <div
        ref={page}
        className="max-sm:relative max-sm:h-full max-sm:w-screen max-sm:shrink-0 max-sm:snap-start max-sm:snap-always max-sm:[transform:translateZ(0)] sm:contents"
      >
        <div key={path} className="max-sm:h-full max-sm:overflow-x-hidden max-sm:overflow-y-auto max-sm:overscroll-y-contain sm:contents">
          {children}
        </div>
        <button
          ref={shade}
          type="button"
          aria-label="Close the pages"
          aria-hidden={!open}
          tabIndex={open ? 0 : -1}
          onClick={close}
          style={{ opacity: 0 }}
          className={`absolute inset-0 z-[60] bg-black sm:hidden ${open ? "" : "pointer-events-none"}`}
        />
      </div>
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

/** The name, the pages and the account button, in a row. A phone has the sheet instead. */
function TopBar() {
  const path = usePathname();
  const here = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const look = (href: string) =>
    here(href) ? "font-semibold underline underline-offset-4" : "text-foreground/70 hover:text-foreground";
  return (
    <header className="flex items-start justify-between gap-6 max-sm:hidden">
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
