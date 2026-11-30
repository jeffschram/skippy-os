"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * The Skippy OS mark, drawing itself: the diagonal grows from the centre, then
 * the folds, then the outline closes; the mark fades and starts again. With
 * reduced motion it is the finished mark, still. The animation is in globals.css.
 *
 * Loading passes through several of these in a row (the page, the sign-in, the
 * database, then each section), each a new element, and a page can show a few
 * at once. They all keep time from when the page opened, so the drawing carries
 * on across them instead of starting over, and the ones on screen move together.
 */
export function LoadingMark({ className }: { className: string }) {
  const mark = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    mark.current?.style.setProperty("--loading-phase", `-${Math.round(performance.now() % 3600)}ms`);
  }, []);
  return (
    <svg ref={mark} viewBox="-6 -6 216 246" fill="none" aria-hidden="true" className={className}>
      <g className="loading-build" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
        {/* The central diagonal grows toward both ends. */}
        <path className="loading-center" pathLength={100} d="M102 117 3 60" />
        <path className="loading-center" pathLength={100} d="M102 117 201 174" />
        {/* The inner folds grow from the diagonal toward the outer edges. */}
        <path className="loading-fold" pathLength={100} d="M52.5 88.5 102 60 151.5 88.5" />
        <path className="loading-fold" pathLength={100} d="M151.5 145.5 102 174 52.5 145.5" />
        {/* Four branches finish the outline, meeting at its top and bottom. */}
        <path className="loading-outline" pathLength={100} d="M151.5 88.5 201 60 102 3" />
        <path className="loading-outline" pathLength={100} d="M151.5 88.5 201 117 201 174 102 231" />
        <path className="loading-outline" pathLength={100} d="M52.5 145.5 3 174 102 231" />
        <path className="loading-outline" pathLength={100} d="M52.5 145.5 3 117 3 60 102 3" />
      </g>
    </svg>
  );
}

/** The whole-page loading screen: the mark, large, in the middle of the screen. */
export function LoadingScreen() {
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center px-6">
      <LoadingMark className="h-24 w-auto" />
      <span className="sr-only">Loading</span>
    </div>
  );
}

/** A section still loading inside a page: the mark, small and faint, where its content will be. */
export function Loading() {
  return (
    <div role="status" className="text-foreground/50">
      <LoadingMark className="h-8 w-auto" />
      <span className="sr-only">Loading</span>
    </div>
  );
}
