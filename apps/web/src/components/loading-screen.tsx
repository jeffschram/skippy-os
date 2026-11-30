"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * The whole-page loading screen: the Skippy OS mark, drawing itself, in the
 * middle of the screen. The diagonal grows from the centre, then the folds,
 * then the outline closes; the mark fades and starts again. With reduced
 * motion it is the finished mark, still. The animation is in globals.css.
 *
 * Loading passes through several of these in a row (the page, the sign-in,
 * the database), each a new element. They all keep time from when the page
 * opened, so the drawing carries on across them instead of starting over.
 */
export function LoadingScreen() {
  const mark = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    mark.current?.style.setProperty("--loading-phase", `-${Math.round(performance.now() % 3600)}ms`);
  }, []);
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center px-6">
      <svg ref={mark} viewBox="-6 -6 216 246" fill="none" aria-hidden="true" className="loading-mark h-24 w-auto">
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
      <span className="sr-only">Loading</span>
    </div>
  );
}
