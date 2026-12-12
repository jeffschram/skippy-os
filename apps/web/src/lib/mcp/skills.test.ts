import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { COMPONENT_KINDS } from "@skippy/shared";
import { SKILLS } from "./skills.generated";

const skillsDir = resolve(import.meta.dirname, "../../../../../plugin/skills");
const body = (text: string) => text.replace(/^---\n[\s\S]*?\n---\n+/, "").trimEnd() + "\n";

describe("the skill text the MCP serves", () => {
  it("matches the plugin's skills; run node scripts/sync-skills.mjs if this fails", () => {
    const names = readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    const componentsDir = resolve(skillsDir, "skippy-dossier/components");
    const components = readdirSync(componentsDir)
      .filter((file) => file.endsWith(".md"))
      .map((file) => file.slice(0, -3));
    expect(Object.keys(SKILLS).sort()).toEqual([...names, ...components.map((name) => `component-${name}`)].sort());
    for (const name of names) {
      const source = readFileSync(resolve(skillsDir, name, "SKILL.md"), "utf8");
      expect(SKILLS[name as keyof typeof SKILLS]).toBe(body(source));
    }
    for (const name of components) {
      const source = readFileSync(resolve(componentsDir, `${name}.md`), "utf8");
      expect(SKILLS[`component-${name}` as keyof typeof SKILLS]).toBe(body(source));
    }
  });

  it("has a skill for every kind of component the app stores", () => {
    for (const kind of COMPONENT_KINDS) {
      expect(Object.keys(SKILLS)).toContain(`component-${kind.replace("_", "-")}`);
    }
  });
});
