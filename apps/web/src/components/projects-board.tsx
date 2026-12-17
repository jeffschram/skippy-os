"use client";

import { api } from "@convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { OwnerPage } from "./owner-page";
import { button, card, Dot, FINISHES, fromToday, PLAN_STAGES, problem, Quiet, showDay, staleNote, Tag, THREAD, toneOf, words } from "./parts";
import { useNow } from "./use-now";
import { Loading } from "./loading-screen";

/**
 * Every project, one row each: labels for how it ends and where it stands, and
 * a line on what comes next. One that ends on a date shows the date and how
 * far off it is. Code is a type of its own, listed apart under Code. Finished
 * ones, and those whose day has passed, fold away.
 */

type Project = FunctionReturnType<typeof api.viewer.board>["projects"][number];

export function ProjectsBoard() {
  return (
    <OwnerPage wide>
      <Board />
    </OwnerPage>
  );
}

const finished = (project: Project) => project.status === "archived" || project.status === "completed" || project.stage === "happened";

function Board() {
  const data = useQuery(api.viewer.board, { now: useNow() });
  const [showFinished, setShowFinished] = useState(false);
  if (data === undefined) return <Loading />;
  const current = data.projects.filter((project) => !finished(project));
  const done = data.projects.filter(finished);
  const projects = current.filter((project) => project.kind !== "code");
  const code = current.filter((project) => project.kind === "code");
  return (
    <div>
      <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.02em] sm:text-3xl">{THREAD.many}</h1>
      <NewProject />
      {projects.length === 0 ? (
        <div className="mt-6">
          <Quiet>Nothing yet. Say what you need in the box on Home.</Quiet>
        </div>
      ) : (
        <Rows projects={projects} />
      )}
      {code.length > 0 ? (
        <div className="mt-10">
          <h2 className="text-lg font-bold tracking-[-0.01em]">Code</h2>
          <Rows projects={code} />
        </div>
      ) : null}
      {done.length > 0 ? (
        <div className="mt-8">
          <button type="button" onClick={() => setShowFinished(!showFinished)} className="text-sm underline underline-offset-2">
            {showFinished ? "Hide" : "Show"} {done.length} finished, archived or past
          </button>
          {showFinished ? <Rows projects={done} /> : null}
        </div>
      ) : null}
    </div>
  );
}

function Rows({ projects }: { projects: Project[] }) {
  return (
    <ul className="mt-4 grid gap-2.5 md:grid-cols-2">
      {projects.map((project) => (
        <Row key={project.slug} project={project} />
      ))}
    </ul>
  );
}

/** What the new-project line can make: a project that ends one of three ways, or code. */
type Making = NonNullable<Project["finish"]> | "code";

/** One line to start a project. It opens the new one's page, where the rest is filled in. */
function NewProject() {
  const create = useMutation(api.viewer.createProject);
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Making>("tasks");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(undefined);
    try {
      const { slug } = await create({
        title,
        ...(kind === "code" ? { kind: "code" as const } : { kind: "general" as const, finish: kind }),
        ...(kind === "date" && date ? { targetDate: date } : {}),
      });
      router.push(`/projects/${slug}`);
    } catch (caught) {
      setError(problem(caught));
      setBusy(false);
    }
  }

  const field = "rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm";
  return (
    <form onSubmit={submit} className="mt-4">
      <div className="flex flex-wrap gap-2">
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={kind === "code" ? "New code project" : "New project"}
          aria-label="New project title"
          className={`min-w-48 flex-1 ${field}`}
        />
        <select value={kind} onChange={(event) => setKind(event.target.value as Making)} aria-label="How it ends" className={field}>
          <option value="tasks">Ends when done</option>
          <option value="date">Ends on a date</option>
          <option value="ongoing">Ongoing</option>
          <option value="code">Code</option>
        </select>
        {kind === "date" ? (
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Its date" className={field} />
        ) : null}
        <button type="submit" disabled={busy || !title.trim()} className={`${button} disabled:opacity-50`}>
          Add
        </button>
      </div>
      {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
    </form>
  );
}

/** What comes next on a row: for a project that ends on a date, the date and what is left to arrange; otherwise the next task. */
function nextLine(project: Project): string | undefined {
  const next = project.nextTasks[0];
  const tasks = next ? `${project.openTaskCount} to do · next: ${next.title}` : undefined;
  // What it is made of that is still moving, ahead of its tasks.
  const moving = project.live > 0 ? `${project.live} in the works` : undefined;
  const todo = [moving, tasks].filter(Boolean).join(" · ") || undefined;
  if (project.finish === "date") {
    const when = project.targetDate ? `${showDay(project.targetDate)}, ${fromToday(project.targetDate)}` : (project.roughDate ?? "no date yet");
    if (project.stage === "set") return `${when} · everything is done`;
    if (project.stage === "intention") return `${when} · nothing to arrange yet`;
    return todo ? `${when} · ${todo}` : when;
  }
  return todo;
}

function Row({ project }: { project: Project }) {
  const stale = staleNote(project);
  const stage = project.stage ? PLAN_STAGES[project.stage] : undefined;
  const plan = project.finish === "date";
  const about = plan ? project.summary : (project.statusNote ?? project.summary);
  const next = nextLine(project);
  return (
    <li className={`relative flex items-start gap-3.5 py-4 pr-4 pl-5 hover:border-foreground/25 ${card}`}>
      <Dot tone={toneOf(project.slug)} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link href={`/projects/${project.slug}`} className="font-semibold after:absolute after:inset-0 after:rounded-xl">
            {project.title}
          </Link>
          {project.finish && project.finish !== "tasks" ? <Tag>{FINISHES[project.finish].label}</Tag> : null}
          {stage ? <Tag kind={stage.tag}>{stage.label}</Tag> : null}
          {project.status !== "active" && !(plan && project.status === "idea") ? <Tag>{words(project.status)}</Tag> : null}
          {project.health ? <Tag kind={project.health}>{words(project.health)}</Tag> : null}
          {stale ? <Tag kind="at_risk">{stale}</Tag> : null}
          {project.waiting > 0 ? <Tag kind="at_risk">{project.waiting === 1 ? "waiting on you" : `${project.waiting} waiting on you`}</Tag> : null}
        </div>
        {next ? <p className="mt-1 truncate text-sm">{next}</p> : null}
        {about ? <p className="mt-0.5 line-clamp-1 text-sm text-muted">{about}</p> : null}
      </div>
    </li>
  );
}

/** Where the project's work happens in Claude. A Claude Project with a link opens it. */
export function ClaudeHome({ home }: { home: Project["claudeHome"] }) {
  if (!home) return null;
  return (
    <p className="mt-3 text-xs text-foreground/60">
      {home.kind === "claude_project" ? (
        home.url ? (
          <a href={home.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
            Open in Claude: {home.name}
          </a>
        ) : (
          <>Claude Project: {home.name}</>
        )
      ) : (
        <>
          Code folder: <code className="font-mono">{home.path}</code>
          {home.repoUrl ? (
            <>
              {" · "}
              <a href={home.repoUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                Repository
              </a>
            </>
          ) : null}
        </>
      )}
    </p>
  );
}
