/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as agenda from "../agenda.js";
import type * as areas from "../areas.js";
import type * as briefing from "../briefing.js";
import type * as captures from "../captures.js";
import type * as chats from "../chats.js";
import type * as components_ from "../components.js";
import type * as crons from "../crons.js";
import type * as files from "../files.js";
import type * as flags from "../flags.js";
import type * as gateway from "../gateway.js";
import type * as goals from "../goals.js";
import type * as ingestion from "../ingestion.js";
import type * as knowledge from "../knowledge.js";
import type * as lib_areas from "../lib/areas.js";
import type * as lib_common from "../lib/common.js";
import type * as lib_entities from "../lib/entities.js";
import type * as lib_links from "../lib/links.js";
import type * as lib_mentions from "../lib/mentions.js";
import type * as lib_remove from "../lib/remove.js";
import type * as lib_searchIndex from "../lib/searchIndex.js";
import type * as lib_sources from "../lib/sources.js";
import type * as linkPictures from "../linkPictures.js";
import type * as links from "../links.js";
import type * as maintenance from "../maintenance.js";
import type * as operations from "../operations.js";
import type * as people from "../people.js";
import type * as push from "../push.js";
import type * as pushNode from "../pushNode.js";
import type * as read from "../read.js";
import type * as reminders from "../reminders.js";
import type * as runner from "../runner.js";
import type * as tasks from "../tasks.js";
import type * as threads from "../threads.js";
import type * as viewer from "../viewer.js";
import type * as viewerChat from "../viewerChat.js";
import type * as viewerMemory from "../viewerMemory.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  agenda: typeof agenda;
  areas: typeof areas;
  briefing: typeof briefing;
  captures: typeof captures;
  chats: typeof chats;
  components: typeof components_;
  crons: typeof crons;
  files: typeof files;
  flags: typeof flags;
  gateway: typeof gateway;
  goals: typeof goals;
  ingestion: typeof ingestion;
  knowledge: typeof knowledge;
  "lib/areas": typeof lib_areas;
  "lib/common": typeof lib_common;
  "lib/entities": typeof lib_entities;
  "lib/links": typeof lib_links;
  "lib/mentions": typeof lib_mentions;
  "lib/remove": typeof lib_remove;
  "lib/searchIndex": typeof lib_searchIndex;
  "lib/sources": typeof lib_sources;
  linkPictures: typeof linkPictures;
  links: typeof links;
  maintenance: typeof maintenance;
  operations: typeof operations;
  people: typeof people;
  push: typeof push;
  pushNode: typeof pushNode;
  read: typeof read;
  reminders: typeof reminders;
  runner: typeof runner;
  tasks: typeof tasks;
  threads: typeof threads;
  viewer: typeof viewer;
  viewerChat: typeof viewerChat;
  viewerMemory: typeof viewerMemory;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
