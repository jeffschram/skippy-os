"use client";

import { useParams } from "next/navigation";
import { OpenChat } from "./chat-side";
import { OwnerPage } from "./owner-page";

/**
 * One older chat, at `/chat/<id>`: an idea chat from before Threads, or an
 * earlier chat about a record. It fills the page, its box at the foot.
 */
export function ChatPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <OwnerPage foot>
      <div className="flex h-[calc(100dvh-7.5rem)] flex-col max-lg:h-[calc(100dvh-6rem)]">
        <OpenChat key={id} id={id} />
      </div>
    </OwnerPage>
  );
}
