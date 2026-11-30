import { Suspense } from "react";
import { LoadingScreen } from "@/components/loading-screen";
import { Home } from "@/components/home";

export default function Page() {
  // The page reads the address in the browser (`?task=` opens a task), which needs this boundary.
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Home />
    </Suspense>
  );
}
