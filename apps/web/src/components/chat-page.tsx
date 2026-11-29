"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * The old address of a chat, `/chat/<id>`. A chat now opens beside the page
 * (`?chat=<id>`, see `chat-side.tsx`), so a bookmark or an old link opens it
 * beside Home.
 */
export function ChatPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  useEffect(() => {
    router.replace(`/?chat=${encodeURIComponent(id)}`);
  }, [id, router]);
  return <p className="mx-auto w-full max-w-3xl px-6 py-16">Opening the chat…</p>;
}
