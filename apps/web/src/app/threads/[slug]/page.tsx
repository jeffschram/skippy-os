import { Suspense } from "react";
import { LoadingScreen } from "@/components/loading-screen";
import { ThreadPage } from "@/components/thread-page";

/**
 * The slug is read in the browser, so the server sends the same shell for every
 * Thread and never reads Thread data itself. The Suspense boundary is what
 * lets that shell be prepared ahead of the request.
 */
export default function Page() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <ThreadPage />
    </Suspense>
  );
}
