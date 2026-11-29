"use client";

import { A2uiSurface, MarkdownComponentContext, type MarkdownComponentProps } from "@a2ui/react";
import { MessageProcessor } from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import { useState, type ComponentProps } from "react";
import { MarkdownText } from "./markdown";

/** A screen's text is Markdown, shown the way chat replies are, so raw HTML stays text. */
const ScreenMarkdown = ({ markdown }: MarkdownComponentProps) => <MarkdownText text={markdown} className="text-base leading-6" />;

/**
 * One screen Claude showed under a reply, drawn by A2UI's own renderer from the
 * A2UI messages the chat keeps. A button press goes to `onAction`, which is
 * read once, when the screen is first drawn, so it must not depend on state
 * that changes. Once the screen is answered it stays in view but takes no
 * more input. Loaded only in
 * the browser, since A2UI's components are web components.
 */

export type ScreenAction = { name: string; context?: unknown; said?: string };

type Props = { messages: string; answered: boolean; onAction: (action: ScreenAction) => void };

// The basic catalog's components are web components, which the React renderer draws; its types do not say so.
type Surfaces = ComponentProps<typeof A2uiSurface>["surface"][];
const surfacesOf = (processor: MessageProcessor) => Array.from(processor.model.surfacesMap.values()) as unknown as Surfaces;

export default function ChatScreen({ messages, answered, onAction }: Props) {
  const [shown] = useState<{ surfaces: Surfaces } | { error: string }>(() => {
    try {
      const processor = new MessageProcessor([basicCatalog], undefined, {
        unifiedOutbound: true,
        outboundListener: (message) => {
          if (!("action" in message) || !message.action) return;
          const { name, context, userMessage } = message.action as { name: string; context?: unknown; userMessage?: unknown };
          onAction({ name, context, said: typeof userMessage === "string" ? userMessage : undefined });
        },
      });
      processor.processMessages(JSON.parse(messages));
      return { surfaces: surfacesOf(processor) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  });

  if ("error" in shown) return <p className="text-sm text-foreground/60">This screen could not be shown.</p>;
  return (
    <div className={`skippy-a2ui ${answered ? "pointer-events-none opacity-60" : ""}`} inert={answered}>
      <MarkdownComponentContext.Provider value={ScreenMarkdown}>
        {shown.surfaces.map((surface) => (
          <A2uiSurface key={surface.id} surface={surface} />
        ))}
      </MarkdownComponentContext.Provider>
    </div>
  );
}
