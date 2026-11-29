import { createMcpHandler } from "@modelcontextprotocol/server";
import { OPERATIONS, type OperationName } from "@skippy/shared";
import { describe, expect, it } from "vitest";
import { GatewayRefusal } from "./gateway";
import { buildServer, type RunOperation } from "./server";

const READ = ["skippy:read"];
const BOTH = ["skippy:read", "skippy:write"];

type Tool = {
  name: string;
  inputSchema: { type: string };
  _meta?: { securitySchemes?: { type: string; scopes: string[] }[] };
};
type Reply = {
  result?: { tools?: Tool[]; isError?: boolean; content?: { type: string; text: string }[] };
  error?: { code: number; message: string };
};

/** Sends one JSON-RPC request to the MCP server the way an MCP client does over HTTP. */
async function rpc(scopes: string[], method: string, params: unknown, run: RunOperation = async () => ({})) {
  const handler = createMcpHandler(() => buildServer({ scopes }, run));
  const response = await handler.fetch(
    new Request("http://localhost:3000/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
    { authInfo: { token: "test", clientId: "test", scopes } },
  );
  const text = await response.text();
  const json = text.startsWith("{") ? text : (text.split("\n").find((line) => line.startsWith("data:")) ?? "").slice(5);
  return JSON.parse(json) as Reply;
}

const toolNames = async (scopes: string[]) =>
  ((await rpc(scopes, "tools/list", {})).result?.tools ?? []).map((tool) => tool.name).sort();

describe("the MCP server", () => {
  it("lists every tool to a caller with both scopes", async () => {
    expect(await toolNames(BOTH)).toEqual([
      "advance_source_cursor",
      "capture",
      "complete_recurrence",
      "complete_task",
      "create_phase",
      "flag_for_owner",
      "get_agenda",
      "get_changes_since",
      "get_context_bundle",
      "get_importance_rubric",
      "get_project",
      "get_skill",
      "get_today",
      "get_ui_guide",
      "ingest_objects",
      "link_entities",
      "list_captures",
      "list_goals",
      "list_projects",
      "propose_promotion",
      "record_briefing",
      "record_ingestion_run",
      "record_project_status",
      "resolve_capture",
      "search",
      "show_ui",
      "sync_calendar",
      "update_phase",
      "upsert_budget_line",
      "upsert_decision",
      "upsert_event",
      "upsert_knowledge",
      "upsert_option",
      "upsert_person",
      "upsert_project",
      "upsert_recurrence",
      "upsert_task",
      "whoami",
    ]);
  });

  it("never lists a write tool to a read-only caller", async () => {
    expect(await toolNames(READ)).toEqual([
      "get_agenda",
      "get_changes_since",
      "get_context_bundle",
      "get_importance_rubric",
      "get_project",
      "get_skill",
      "get_today",
      "get_ui_guide",
      "list_captures",
      "list_goals",
      "list_projects",
      "search",
      "whoami",
    ]);
  });

  it("hands over a skill's instructions without asking Convex", async () => {
    const calls: OperationName[] = [];
    const reply = await rpc(READ, "tools/call", { name: "get_skill", arguments: { name: "skippy-status" } }, async (operation) => {
      calls.push(operation);
      return {};
    });
    expect(calls).toEqual([]);
    expect(reply.result?.content?.[0].text).toContain("record_project_status");
  });

  it("compiles a screen's Express before Convex sees it, and refuses one outside the catalog", async () => {
    const seen: Record<string, unknown>[] = [];
    const run: RunOperation = async (_operation, args) => {
      seen.push(args);
      return { shown: ["pick"] };
    };
    const express = 'surface("pick")\nroot = Column([Text("Which one?"), Button(Text("The first"), "primary", Event("choose", {option: "first"}, userMessage="The first one"))])';
    const shown = await rpc(BOTH, "tools/call", { name: "show_ui", arguments: { chatId: "c1", express } }, run);
    expect(shown.result?.isError).toBeFalsy();
    expect(seen).toHaveLength(1);
    expect(seen[0].express).toBeUndefined();
    const surfaces = seen[0].surfaces as { surfaceId: string; messages: string }[];
    expect(surfaces.map((surface) => surface.surfaceId)).toEqual(["pick"]);
    const messages = JSON.parse(surfaces[0].messages) as { createSurface?: { components: { component: string }[] } }[];
    expect(messages[0].createSurface?.components.map((component) => component.component)).toContain("Button");

    const refused = await rpc(BOTH, "tools/call", { name: "show_ui", arguments: { chatId: "c1", express: 'surface("x")\nroot = Video("a.mp4")' } }, run);
    expect(refused.result?.isError).toBe(true);
    expect(refused.result?.content?.[0].text).toMatch(/not shown[\s\S]*Video/);
    expect(seen).toHaveLength(1);
  });

  it("hands over the screen guide, made from the chat catalog", async () => {
    const reply = await rpc(READ, "tools/call", { name: "get_ui_guide", arguments: {} });
    const text = reply.result?.content?.[0].text ?? "";
    expect(text).toContain("userMessage");
    expect(text).toContain("CheckBox(");
    expect(text).not.toContain("Video(");
  });

  it("will not run a write tool for a read-only caller", async () => {
    const calls: OperationName[] = [];
    const reply = await rpc(READ, "tools/call", { name: "upsert_task", arguments: { title: "x" } }, async (operation) => {
      calls.push(operation);
      return {};
    });
    expect(calls).toEqual([]);
    expect(reply.error ?? reply.result?.isError).toBeTruthy();
  });

  it("passes valid arguments through and returns what Convex answered", async () => {
    const seen: unknown[] = [];
    const reply = await rpc(
      BOTH,
      "tools/call",
      { name: "upsert_task", arguments: { title: "Buy milk", dueAt: "2026-11-25", description: null } },
      async (operation, args) => {
        seen.push([operation, args]);
        return { created: true };
      },
    );
    expect(seen).toEqual([["upsert_task", { title: "Buy milk", dueAt: "2026-11-25", description: null }]]);
    expect(JSON.parse(reply.result?.content?.[0].text ?? "")).toEqual({ created: true });
  });

  it("rejects arguments that do not fit the tool before anything runs", async () => {
    const calls: OperationName[] = [];
    const reply = await rpc(
      BOTH,
      "tools/call",
      { name: "upsert_task", arguments: { title: "x", status: "finished" } },
      async (operation) => {
        calls.push(operation);
        return {};
      },
    );
    expect(calls).toEqual([]);
    expect(reply.error ?? reply.result?.isError).toBeTruthy();
  });

  it("takes a list sent as JSON text, as a client with an older tool definition sends it", async () => {
    const seen: unknown[] = [];
    const reply = await rpc(
      BOTH,
      "tools/call",
      { name: "upsert_person", arguments: { id: "p1", aliases: '["Sammy", "Sam R"]' } },
      async (operation, args) => {
        seen.push([operation, args]);
        return { updated: true };
      },
    );
    expect(reply.result?.isError).toBeFalsy();
    expect(seen).toEqual([["upsert_person", { id: "p1", aliases: ["Sammy", "Sam R"] }]]);
    const tools = (await rpc(BOTH, "tools/list", {})).result?.tools ?? [];
    const person = tools.find((tool) => tool.name === "upsert_person") as unknown as {
      inputSchema: { properties: { aliases: unknown } };
    };
    expect(JSON.stringify(person.inputSchema.properties.aliases)).toContain('"array"');
  });

  it("reports a refusal from Convex as a tool error the model can read", async () => {
    const reply = await rpc(BOTH, "tools/call", { name: "get_project", arguments: { project: "missing" } }, async () => {
      throw new GatewayRefusal("not_found", 'There is no project with the slug "missing".');
    });
    const text = reply.result?.content?.[0].text ?? "";
    expect(reply.result?.isError).toBe(true);
    expect(text).toContain("not_found");
    expect(text).toContain('slug "missing"');
  });

  it("describes every tool input", async () => {
    const tools = (await rpc(BOTH, "tools/list", {})).result?.tools ?? [];
    expect(tools.length).toBeGreaterThan(0);
    for (const tool of tools) expect(tool.inputSchema.type, tool.name).toBe("object");
  });

  it("tags every tool with the one scope it needs, for clients that read it when linking", async () => {
    const tools = (await rpc(BOTH, "tools/list", {})).result?.tools ?? [];
    for (const tool of tools) {
      const scope = tool.name === "get_skill" || tool.name === "get_ui_guide" ? "skippy:read" : OPERATIONS[tool.name as OperationName].scope;
      expect(tool._meta?.securitySchemes, tool.name).toEqual([{ type: "oauth2", scopes: [scope] }]);
    }
  });
});
