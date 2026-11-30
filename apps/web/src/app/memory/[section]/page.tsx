import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingScreen } from "@/components/loading-screen";
import { MemoryPage } from "@/components/memory-page";

export const metadata: Metadata = { title: "Memory · Skippy OS" };

/** The section is read in the browser, so the server sends the same shell for every section. */
export default function Page() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <MemoryPage />
    </Suspense>
  );
}
