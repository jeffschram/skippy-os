"use client";

import { SignInButton, SignOutButton, UserButton, useAuth } from "@clerk/nextjs";
import { Brain, CalendarBlank, Folders, GearSix, House, List, Pulse } from "@phosphor-icons/react";
import { api } from "@convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PaneBar, PaneButton } from "./chat-side";
import { ItemDetails } from "./item-details";
import { LoadingScreen } from "./loading-screen";
import { Logo } from "./logo";
import { ServiceWorker } from "./notifications";
import { button, THREAD } from "./parts";
import { TaskDetails } from "./task-details";

/**
 * The frame every page of the dashboard sits in. Signed out, it is a wall with
 * a sign-in button. Signed in as the owner, it shows the page, and mounts the
 * details views that open over any page. Signed in as anyone else, it shows nothing.
 *
 * The wall is a courtesy. What keeps the data private is that every Convex
 * function checks the sign-in and answers the owner only.
 */


const NAV = [
  { href: "/", label: "Home", icon: House },
  { href: "/projects", label: THREAD.many, icon: Folders },
  { href: "/agenda", label: "Agenda", icon: CalendarBlank },
  { href: "/memory", label: "Memory", icon: Brain },
  { href: "/activity", label: "Activity", icon: Pulse },
  { href: "/settings", label: "Settings", icon: GearSix },
];

type Frame = {
  /** For list pages; reading pages use the narrower column. */
  wide?: boolean;
  /** A page that pins its own box to write in at its foot, as Home and a Thread's do: the frame leaves no room under it. */
  foot?: boolean;
  children: ReactNode;
};

export function OwnerPage({ wide, foot, children }: Frame) {
  const clerk = useAuth();
  const convex = useConvexAuth();

  if (!clerk.isLoaded) return <LoadingScreen />;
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
  if (convex.isLoading) return <LoadingScreen />;
  if (!convex.isAuthenticated) {
    return (
      <Wall>
        <p>You are signed in, but Skippy OS could not confirm that with its database. Sign out and sign in again.</p>
        <SignOut />
      </Wall>
    );
  }
  return (
    <ForOwner wide={wide} foot={foot}>
      {children}
    </ForOwner>
  );
}

function ForOwner({ wide, foot, children }: Frame) {
  const me = useQuery(api.viewer.me);
  if (me === undefined) return <LoadingScreen />;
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
      <Panes wide={wide} foot={foot}>
        {children}
      </Panes>
      <ServiceWorker />
      <TaskDetails />
      <ItemDetails />
    </>
  );
}

/** The panes of the row on a phone, left to right. */
type Pane = "pages" | "page";

/** How dark the page gets beside the open sheet of pages. */
const DARKEST = 0.55;

/**
 * On a wide screen (1024 pixels and up) the pages are in the top bar and the
 * page's column is centred under it. Narrower, the sheet of pages sits to the
 * left of the page in one sideways scroller that snaps to each, a swipe away;
 * the page scrolls up and down in a scroller of its own, so the browser locks
 * each swipe to one direction. A bar at the top names the page and opens the
 * sheet, for anyone who does not swipe. There is no chat beside a page: Home
 * and a Thread pin their own box to the foot.
 *
 * The page darkens with the sheet's slide, frame by frame, set straight on
 * the shade so a swipe re-renders nothing. While the keyboard is up the row
 * shrinks to the part of the screen it leaves, so a pinned box stays above it.
 */
function Panes({ wide, foot, children }: Frame) {
  const path = usePathname();
  const rail = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<Pane>("page");

  function go(pane: Pane, smooth = true) {
    const left = pane === "pages" ? 0 : page.current?.offsetLeft;
    if (rail.current && left !== undefined) rail.current.scrollTo({ left, behavior: smooth ? "smooth" : "instant" });
  }

  // Start on the page, before anything is painted.
  useLayoutEffect(() => {
    go("page", false);
  }, []);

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
    const shown = pageAt > 0 ? Math.min(Math.max(1 - left / pageAt, 0), 1) : 0;
    if (shade.current) shade.current.style.opacity = String(shown * DARKEST);
    setAt(left < pageAt / 2 ? "pages" : "page");
  }

  const here = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const pageLabel = path.startsWith("/projects/") ? THREAD.one : (NAV.find((item) => here(item.href))?.label ?? "Skippy OS");
  return (
    <div
      ref={rail}
      onScroll={moved}
      className="max-lg:fixed max-lg:inset-0 max-lg:flex max-lg:snap-x max-lg:snap-mandatory max-lg:overflow-x-auto max-lg:overflow-y-hidden max-lg:overscroll-x-none [scrollbar-width:none] lg:mx-auto lg:flex lg:max-w-[1440px] lg:items-start [&::-webkit-scrollbar]:hidden"
    >
      {/* The top bar's band runs the whole width of the window, past the 1440-pixel column, behind the top bar and the chat's header. */}
      <div aria-hidden className="fixed inset-x-0 top-0 z-20 h-[4.5rem] border-b border-line bg-card max-lg:hidden" />
      <nav
        aria-label="Pages"
        className="flex h-full w-[80vw] max-w-80 shrink-0 snap-start snap-always flex-col overflow-y-auto overscroll-y-contain border-r border-line bg-card px-4 pt-[max(2rem,calc(env(safe-area-inset-top)+1rem))] pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+1rem))] lg:hidden"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-2">
          <Logo />
          <TestCopy />
        </div>
        <ul className="mt-8 space-y-1">
          {NAV.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={here(item.href) ? "page" : undefined}
                onClick={() => go("page")}
                className={`flex items-center gap-3 rounded-xl px-3 py-3 text-lg font-semibold ${here(item.href) ? "bg-foreground text-background" : "text-foreground/75"}`}
              >
                <item.icon aria-hidden size={22} weight={here(item.href) ? "fill" : "regular"} />
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-auto px-2 pt-6">
          <UserButton />
        </div>
      </nav>
      <div ref={page} className="max-lg:relative max-lg:h-full max-lg:w-screen max-lg:shrink-0 max-lg:snap-start max-lg:snap-always lg:min-w-0 lg:flex-1">
        <div key={path} className="max-lg:h-full max-lg:overflow-x-hidden max-lg:overflow-y-auto max-lg:overscroll-y-contain">
          <div className="sticky top-0 z-30 border-b border-line bg-card pt-[env(safe-area-inset-top)] lg:hidden">
            <PaneBar
              on="page"
              pageLabel={pageLabel}
              onPage={() => undefined}
              onChat={() => undefined}
              left={
                <PaneButton label="Pages" onClick={() => go("pages")}>
                  <List aria-hidden size={18} />
                </PaneButton>
              }
            />
          </div>
          <TopBar />
          {/* A page with its own box pinned to the bottom ends flush and keeps no room under itself. */}
          <div
            className={`mx-auto w-full px-6 pt-10 max-lg:px-4 max-lg:pt-6 ${foot ? "" : "pb-16 max-lg:pb-[max(2rem,calc(env(safe-area-inset-bottom)+1rem))]"} ${wide ? "max-w-5xl" : "max-w-3xl"}`}
          >
            <main>{children}</main>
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
    </div>
  );
}

function TestCopy() {
  if (process.env.NODE_ENV !== "development") return null;
  return (
    <span
      title="This is the test copy on this computer. It has its own data and its own sign-in, and the Mac mini does not answer chats here."
      className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300"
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
      <h1>
        <Logo size="lg" />
      </h1>
      <div className="mt-6 text-base leading-7">{children}</div>
    </main>
  );
}

/**
 * The bar across the top of the page on a wide screen: the S mark, the
 * pages as a row of pills with the one showing in black, and the account
 * button. It stays put as the page scrolls, level with the chat's header. A
 * narrower screen has the sheet instead.
 */
function TopBar() {
  const path = usePathname();
  const here = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <header className="sticky top-0 z-30 grid h-[4.5rem] grid-cols-[1fr_auto_1fr] items-center gap-4 border-b border-line bg-card px-6 max-lg:hidden xl:px-8">
      <div className="flex items-center gap-3">
        <Link href="/" className="flex" aria-label="Skippy OS, Home">
          <Logo />
        </Link>
        <TestCopy />
      </div>
      <nav aria-label="Pages" className="flex gap-0.5 rounded-full bg-foreground/[0.06] p-1">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={here(item.href) ? "page" : undefined}
            className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${here(item.href) ? "bg-foreground text-background" : "text-foreground/70 hover:text-foreground"}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="flex justify-end">
        <UserButton />
      </div>
    </header>
  );
}
