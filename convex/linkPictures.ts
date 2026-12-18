import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, type MutationCtx } from "./_generated/server";

/**
 * A picture for a candidate, read from the page its link points to. A page
 * says what picture stands for it (the one a link preview shows), and what
 * its site's icon is. The picture is kept when there is one, and the icon
 * beside it, so a row can show the thing itself or at least where it is from.
 *
 * Only the page's own address is fetched, without the owner's cookies or
 * anything about them. Many shops refuse a read from a data centre, so when
 * this finds no picture the chat runner on the mini reads the page too, from
 * the owner's own connection (see `picturesWanted` in runner.ts). A site that
 * refuses both is left alone: the row keeps its plain icon.
 */

const TIMEOUT_MS = 8000;
const MAX_HTML = 400_000;

const attribute = (tag: string, name: string) => new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag)?.slice(2).find(Boolean);

/** The first web address in the list that is whole and http(s), made absolute against the page. */
function absolute(found: string | undefined, page: string): string | undefined {
  if (!found) return undefined;
  try {
    const address = new URL(found.replace(/&amp;/g, "&").trim(), page);
    if (address.protocol !== "https:" && address.protocol !== "http:") return undefined;
    // A secure page that names a plain-http picture (many shops do) still serves it securely, and a browser will not show the plain one.
    if (address.protocol === "http:" && page.startsWith("https:")) address.protocol = "https:";
    return address.toString().slice(0, 2000);
  } catch {
    return undefined;
  }
}

/** What a page's head says its picture and its icon are. */
export function picturesIn(html: string, page: string): { image?: string; icon?: string } {
  const head = html.slice(0, MAX_HTML);
  const metas = head.match(/<meta\b[^>]*>/gi) ?? [];
  const named = (...names: string[]) => {
    for (const name of names) {
      const tag = metas.find((meta) => [attribute(meta, "property"), attribute(meta, "name")].some((value) => value?.toLowerCase() === name));
      const content = tag ? attribute(tag, "content") : undefined;
      if (content) return content;
    }
    return undefined;
  };
  const links = (head.match(/<link\b[^>]*>/gi) ?? []).map((link) => ({ rel: attribute(link, "rel")?.toLowerCase() ?? "", href: attribute(link, "href") }));
  // The large touch icon first: a 16-pixel favicon is a smudge at the size a row shows.
  const icon = links.find((link) => link.rel.includes("apple-touch-icon"))?.href ?? links.find((link) => link.rel.split(/\s+/).includes("icon"))?.href ?? "/favicon.ico";
  return { image: absolute(named("og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"), page), icon: absolute(icon, page) };
}

export const find = internalAction({
  args: { component: v.id("components"), candidate: v.string(), url: v.string() },
  handler: async (ctx, args) => {
    let found: { image?: string; icon?: string } = {};
    try {
      const response = await fetch(args.url, {
        redirect: "follow",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { accept: "text/html,application/xhtml+xml", "user-agent": "Mozilla/5.0 (compatible; link-preview)" },
      });
      if (response.ok && (response.headers.get("content-type") ?? "").includes("html")) {
        found = picturesIn(await response.text(), response.url || args.url);
      }
    } catch {
      // Refused, slow or not there: nothing to keep.
    }
    // A page that would not be read still has a site, and most sites keep an icon here.
    if (!found.icon) found.icon = absolute("/favicon.ico", args.url);
    if (found.image || found.icon) await ctx.runMutation(internal.linkPictures.keep, { ...args, ...found });
    return null;
  },
});

export type Found = { component: Id<"components">; candidate: string; url: string; image?: string; icon?: string };

/** Puts what was found on the candidate, unless it has since gone, moved to another link, or been given a picture. */
export async function keepPictures(ctx: MutationCtx, args: Found): Promise<void> {
  const component = await ctx.db.get(args.component);
  const candidate = component?.candidates?.find((one) => one.id === args.candidate);
  if (!component || !candidate || candidate.url !== args.url) return;
  const next = { ...candidate, ...(candidate.image || !args.image ? {} : { image: args.image }), ...(args.icon ? { icon: args.icon } : {}) };
  await ctx.db.patch(component._id, { candidates: component.candidates!.map((one) => (one.id === candidate.id ? next : one)) });
}

export const keep = internalMutation({
  args: { component: v.id("components"), candidate: v.string(), url: v.string(), image: v.optional(v.string()), icon: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await keepPictures(ctx, args);
    return null;
  },
});

/**
 * Looks for a picture for every candidate that has a link and was added
 * before pictures were read by themselves. Safe to run again:
 * `npx convex run linkPictures:fillIn`.
 */
export const fillIn = internalMutation({
  args: {},
  handler: async (ctx) => {
    let asked = 0;
    for (const component of await ctx.db.query("components").collect()) {
      for (const candidate of component.candidates ?? []) {
        if (!candidate.url || candidate.icon || asked >= 300) continue;
        // Spread out, so one site is not asked for many pages at once.
        await ctx.scheduler.runAfter(asked * 500, internal.linkPictures.find, { component: component._id, candidate: candidate.id, url: candidate.url });
        asked++;
      }
    }
    return { asked };
  },
});
