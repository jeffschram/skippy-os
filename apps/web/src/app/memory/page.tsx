import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingScreen } from "@/components/loading-screen";
import { MemoryPage } from "@/components/memory-page";

export const metadata: Metadata = { title: "Memory · Skippy OS" };

export default function Page() {
  // The page reads the address in the browser (`?item=` opens a record), which needs this boundary.
  return (
    <Suspense fallback={<LoadingScreen />}>
      <MemoryPage />
    </Suspense>
  );
}
