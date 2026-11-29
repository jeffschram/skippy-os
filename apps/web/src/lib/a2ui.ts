import { A2uiGenerator, CatalogConfig, ComponentPruningTransformer, ExpressFormatFactory, FunctionPruningTransformer, type A2uiRequestProcessor } from "@a2ui/agent";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";

/**
 * Screens in a dashboard chat, written by Claude in A2UI Express and compiled
 * here into standard A2UI messages. The catalog is A2UI's own basic one, cut
 * down to what a chat needs; the chat draws it with A2UI's React renderer.
 * Anything outside the catalog is refused with a message Claude can act on.
 */

/** The components a chat screen may use. */
export const CHAT_UI_COMPONENTS = ["Text", "Row", "Column", "Card", "Divider", "Button", "CheckBox", "ChoicePicker"];
const CHAT_UI_FUNCTIONS = ["formatCurrency", "formatDate", "formatNumber", "pluralize", "openUrl"];
/** How long the Express text may be, and how many screens one call may show. */
export const MAX_EXPRESS = 20_000;
const MAX_SURFACES = 3;

let cached: A2uiRequestProcessor | undefined;

function processor(): A2uiRequestProcessor {
  if (!cached) {
    const config = new CatalogConfig(basicCatalog, [new ComponentPruningTransformer(CHAT_UI_COMPONENTS), new FunctionPruningTransformer(CHAT_UI_FUNCTIONS)]);
    const generator = new A2uiGenerator([config], undefined, new ExpressFormatFactory());
    cached = generator.createProcessor({ "1.0": { supportedCatalogIds: [basicCatalog.id] } });
  }
  return cached;
}

/** Skippy's own rules, put in front of A2UI's Express guide. */
const RULES = `# Screens in a Skippy OS chat

You can show the owner a small screen under your reply, drawn from A2UI components, by calling show_ui with A2UI Express text. Use one when it beats prose:
- the owner has to choose between a few options: a button for each;
- a few options compared side by side: a Row of Cards, each with its facts and a button;
- a checklist to tick through: CheckBoxes, or a ChoicePicker with the "checkbox" displayStyle, bound to the data model, and a button that sends the ticks back. Leave the ChoicePicker's label out and put any heading in a Text above it.
Otherwise write text. One screen per reply, small: up to six options or fifteen checklist items.

How it behaves:
- Your reply text still says what matters; the screen sits under it.
- Pressing a button sends the owner's answer as their next message in this chat and closes the screen. Give every button's Event a userMessage in the owner's own words, such as Event("choose", {option: "harbour"}, userMessage="Let's go with the Harbour Inn"). Put what you need to know in the context; you receive both.
- Ticks and choices on a screen are not saved anywhere until a button sends them, so include them in the Event context, such as Event("done", {items: $/items}, userMessage="Here is what I have").
- To make a record from a choice, offer it with propose_promotion after the owner answers, as usual.
- Text takes Markdown: make a title **bold**, and put small facts such as a price in the "caption" variant. There are no heading variants.
- For options side by side, give each Card a weight of 1 in the Row, so they share the width. On a phone they stack.
- Never put a Card inside a Card. Options side by side are Cards in a Row, with no Card around the Row. Put a single question or checklist in one Card, so it stands apart from your reply.
- Start with surface("<a short id>"). Wrap the Express in <a2ui> and </a2ui> or not, as you like. Never put Express in your reply text.
- If show_ui refuses the screen, it says why: fix that and call it again.

`;

/** What Claude reads before writing its first screen: Skippy's rules, then A2UI's Express guide for this catalog. */
export function chatUiGuide(): string {
  return RULES + processor().promptSnippet;
}

/** One screen, as the chat keeps it: its id and its A2UI messages, as JSON text. */
export type ChatSurface = { surfaceId: string; messages: string };

/** Turns Claude's Express into checked A2UI messages, one entry per screen. Throws with a message Claude can act on. */
export function compileChatUi(express: string): ChatSurface[] {
  const text = express.trim();
  if (!text) throw new Error("express is empty.");
  if (text.length > MAX_EXPRESS) throw new Error(`express is longer than ${MAX_EXPRESS} characters. Show a smaller screen.`);
  const wrapped = text.includes("<a2ui>") ? text : `<a2ui>\n${text}\n</a2ui>`;
  const bySurface = new Map<string, unknown[]>();
  for (const part of processor().parseResponse(wrapped)) {
    if (part.type !== "a2ui") continue;
    for (const message of part.a2ui) {
      const body = message as unknown as Record<string, { surfaceId?: string } | undefined>;
      const surfaceId = Object.values(body).find((value) => typeof value === "object" && value?.surfaceId)?.surfaceId;
      if (!surfaceId) continue;
      bySurface.set(surfaceId, [...(bySurface.get(surfaceId) ?? []), message]);
    }
  }
  if (bySurface.size === 0) throw new Error("That made no screen. Start with surface(\"an-id\") and assign the top component to root.");
  if (bySurface.size > MAX_SURFACES) throw new Error(`One call shows up to ${MAX_SURFACES} screens.`);
  return [...bySurface].map(([surfaceId, messages]) => ({ surfaceId, messages: JSON.stringify(messages) }));
}
