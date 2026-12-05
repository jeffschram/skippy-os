/**
 * The Skippy OS mark and the SKIPPY OS wordmark. The mark is drawn in currentColor,
 * so it follows the text colour in light and in dark. Its lines are a little heavier
 * than the original drawing (docs/brand/skippy-logo.svg) so they hold up at text size.
 */
export function Mark({ className = "h-6 w-auto" }: { className?: string }) {
  return (
    <svg viewBox="-6 -6 216 246" fill="none" aria-hidden="true" className={className}>
      <g stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M102 3 201 60 151.5 88.5 201 117 201 174 102 231 3 174 52.5 145.5 3 117 3 60Z" />
        <path d="M3 60 201 174M52.5 88.5 102 60 151.5 88.5M52.5 145.5 102 174 151.5 145.5" />
      </g>
    </svg>
  );
}

/** The app icon in small: the mark in white on an ink tile, as on the Home Screen. */
export function Tile({ big }: { big?: boolean }) {
  return (
    <span className={`grid shrink-0 place-items-center bg-foreground text-background ${big ? "size-10 rounded-[10px]" : "size-8 rounded-lg"}`}>
      <Mark className={big ? "h-6 w-auto" : "h-5 w-auto"} />
    </span>
  );
}

/**
 * The tile, with the name beside it on phones only: from tablet width (768px) up the
 * tile stands alone. Screen readers hear "Skippy OS" either way.
 */
export function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  const big = size === "lg";
  return (
    <span className="inline-flex items-center gap-2.5" aria-label="Skippy OS" role="img">
      <Tile big={big} />
      <span aria-hidden="true" className={`font-bold tracking-[-0.01em] md:hidden ${big ? "text-xl" : "text-[1.05rem]"}`}>
        Skippy OS
      </span>
    </span>
  );
}
