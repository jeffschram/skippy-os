import { McpServer, type CallToolResult } from "@modelcontextprotocol/server";
import { OPERATIONS, SCOPE_READ, type OperationName, type OAuthPrincipal, type Scope } from "@skippy/shared";
import { z } from "zod";
import { chatUiGuide, compileChatUi } from "../a2ui";
import { GatewayRefusal } from "./gateway";
import { SKILLS, type SkillName } from "./skills.generated";

/** Names a skill had before, still answered so a session holding older instructions is not refused. */
const OLDER_NAMES: Record<string, SkillName> = { "skippy-dossier": "skippy-space", "skippy-plan-project": "skippy-plan-thread" };
import { TOOLS } from "./tools";

const INSTRUCTIONS = [
  "Skippy OS is the owner's personal system for Threads, tasks and what is worth remembering.",
  "Threads are named by slug; every other record by its id.",
  "Read with search, get_context_bundle, list_threads, get_thread, get_today, get_agenda and get_changes_since.",
  "Write with upsert_thread, create_phase, update_phase, upsert_task, complete_task, upsert_person, upsert_knowledge, upsert_event, upsert_recurrence, complete_recurrence and link_entities.",
  "A Thread is a request and whatever has gathered under it. It is made of components (a purchase, an event, a decision, a question, a message, a note, a group), each moving from request through exploring, proposed and committed to done. Work them with upsert_component and upsert_candidate, following the skippy-space skill; a question for the owner goes on the component as its ask.",
  "Before saving a person or something to remember, search for it, so the same thing is not saved twice.",
  "The inbox holds quick captures waiting to be filed: capture adds one, list_captures reads them, and resolve_capture marks one as filed or discarded.",
  "When you work on a Skippy Thread, call record_thread_status when a milestone is reached, a decision is made, something gets blocked, or the session ends.",
  "When instructions say to follow a Skippy skill (one that get_skill lists) and you do not already have its text, call get_skill for it and follow what it returns.",
  "When the owner asks you to find, compare or buy something, follow the shopping skill.",
  "An ingestion pass uses get_importance_rubric, record_ingestion_run, sync_calendar, ingest_objects, advance_source_cursor and record_briefing; leave those alone outside a pass. flag_for_owner puts something the owner must decide, answer or do soon at the top of their Home.",
  "Every write is logged with you as its author.",
].join(" ");

/**
 * The OAuth scope a tool needs, in the form ChatGPT reads from a tool's `_meta`
 * to decide what to ask for when it links an account. Other clients ignore it.
 */
function securitySchemes(scope: Scope) {
  return { securitySchemes: [{ type: "oauth2", scopes: [scope] }] };
}

/** Runs one operation for the caller and returns what Convex answered. */
export type RunOperation = (operation: OperationName, args: Record<string, unknown>) => Promise<unknown>;

/**
 * Builds the MCP server for one request from one verified caller. A tool whose
 * scope the caller was not granted is not registered, so it is never listed.
 */
export function buildServer(principal: Pick<OAuthPrincipal, "scopes">, run: RunOperation): McpServer {
  const server = new McpServer({ name: "skippy-os", version: "0.2.0" }, { instructions: INSTRUCTIONS });

  async function answer(operation: OperationName, args: Record<string, unknown>): Promise<CallToolResult> {
    // A screen arrives as Express and goes to Convex as checked A2UI messages.
    if (operation === "show_ui") {
      const { express, ...rest } = args;
      try {
        args = { ...rest, surfaces: compileChatUi(String(express ?? "")) };
      } catch (error) {
        return { isError: true, content: [{ type: "text", text: `That screen was not shown. ${error instanceof Error ? error.message : String(error)}` }] };
      }
    }
    try {
      const result = await run(operation, args);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      if (error instanceof GatewayRefusal) {
        return { isError: true, content: [{ type: "text", text: error.message }] };
      }
      throw error;
    }
  }

  for (const name of Object.keys(TOOLS) as OperationName[]) {
    if (!principal.scopes.includes(OPERATIONS[name].scope)) continue;
    const tool = TOOLS[name];
    server.registerTool(
      name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        annotations:
          tool.kind === "read"
            ? { readOnlyHint: true }
            : { readOnlyHint: false, destructiveHint: false, idempotentHint: tool.idempotent ?? false },
        _meta: securitySchemes(OPERATIONS[name].scope),
      },
      (args: Record<string, unknown>) => answer(name, args ?? {}),
    );
  }

  // Answered here, not by Convex: the skill text ships with the site.
  if (principal.scopes.includes(SCOPE_READ)) {
    server.registerTool(
      "get_skill",
      {
        title: "Get skill",
        description:
          "Returns the working instructions for a Skippy skill: skippy-status (when and how to report on a Skippy thread), skippy-capture (what to save where), skippy-ingest (how to run an ingestion pass), skippy-nightly-sweep (how to write a report from unreported commits), skippy-weekly-review (how to write the weekly review), skippy-plan-thread (how to turn a brief into phases and tasks), skippy-space (what a Thread is made of and how its components move from a request to a result), component-<name> (how to work one kind of component, such as component-purchase or component-follow-up; skippy-space lists them), skippy-delegate (how to work a task the owner handed over from the dashboard) or shopping (how to find, compare and source things to buy). Call it when instructions say to follow one of these skills and you do not already have its text loaded.",
        inputSchema: {
          name: z.enum([...(Object.keys(SKILLS) as [SkillName, ...SkillName[]]), ...Object.keys(OLDER_NAMES)]).describe("The skill to read."),
        },
        annotations: { readOnlyHint: true },
        _meta: securitySchemes(SCOPE_READ),
      },
      ({ name }): CallToolResult => ({ content: [{ type: "text", text: SKILLS[(OLDER_NAMES[name] ?? name) as SkillName] }] }),
    );
  }

  // Answered here too: the guide is made from the chat catalog that ships with the site.
  if (principal.scopes.includes(SCOPE_READ)) {
    server.registerTool(
      "get_ui_guide",
      {
        title: "Get the screen guide",
        description:
          "Returns how to write a screen for show_ui in A2UI Express: when to use one, how buttons answer, and every component and its arguments. Call it once in a dashboard chat before your first show_ui.",
        inputSchema: {},
        annotations: { readOnlyHint: true },
        _meta: securitySchemes(SCOPE_READ),
      },
      (): CallToolResult => ({ content: [{ type: "text", text: chatUiGuide() }] }),
    );
  }

  return server;
}
