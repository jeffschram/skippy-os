import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingScreen } from "@/components/loading-screen";
import { ThreadsBoard } from "@/components/threads-board";

export const metadata: Metadata = { title: "Threads · Skippy OS" };

export default function Page() {
  // The page reads the address in the browser (`?task=` opens a task), which needs this boundary.
  return (
    <Suspense fallback={<LoadingScreen />}>
      <ThreadsBoard />
    </Suspense>
  );
}
