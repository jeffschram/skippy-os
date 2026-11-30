import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingScreen } from "@/components/loading-screen";
import { ChatPage } from "@/components/chat-page";

export const metadata: Metadata = { title: "Chat · Skippy OS" };

/** The chat's id is read in the browser, so the server sends the same shell for every chat. */
export default function Page() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <ChatPage />
    </Suspense>
  );
}
