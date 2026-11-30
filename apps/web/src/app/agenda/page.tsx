import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingScreen } from "@/components/loading-screen";
import { Agenda } from "@/components/agenda";

export const metadata: Metadata = { title: "Agenda · Skippy OS" };

export default function Page() {
  // The page reads the address in the browser (`?task=` opens a task), which needs this boundary.
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Agenda />
    </Suspense>
  );
}
