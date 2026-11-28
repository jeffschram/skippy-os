"use client";

import { useSyncExternalStore } from "react";

/**
 * Which half of a project's page shows: its details, or its one chat. Kept
 * outside React so the docked box can see it: in Chat it steps aside for the
 * chat's own box, and a chat sent from it on the page switches to Chat.
 */
export type ProjectPane = "details" | "chat";

let pane: ProjectPane = "details";
const listeners = new Set<() => void>();

export function setProjectPane(next: ProjectPane) {
  if (next === pane) return;
  pane = next;
  for (const listener of listeners) listener();
}

export function useProjectPane(): ProjectPane {
  return useSyncExternalStore(
    (changed) => {
      listeners.add(changed);
      return () => listeners.delete(changed);
    },
    () => pane,
    () => "details",
  );
}
