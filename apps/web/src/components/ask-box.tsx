"use client";

import { api } from "@convex/_generated/api";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CHAT_FILE_TYPES, Composer } from "./composer";
import { useUpload } from "./files";
import { problem } from "./parts";

/**
 * The box at the top of Home: say what you need. Whatever is typed becomes a
 * Thing, with the words kept as its request, and its page opens while Claude
 * works out what it is made of. There is no deciding first whether it is a
 * project: a small one stays small.
 */
export function AskBox() {
  const begin = useMutation(api.viewerChat.startThing);
  const upload = useUpload();
  const router = useRouter();
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  async function submit() {
    if (!text.trim() || sending) return;
    setError(undefined);
    setSending(true);
    try {
      const sent = await Promise.all(files.map((file) => upload(file)));
      const { slug } = await begin({ text, ...(sent.length > 0 ? { files: sent } : {}) });
      router.push(`/projects/${slug}`);
    } catch (caught) {
      setError(caught instanceof Error && !("data" in caught) ? caught.message : problem(caught));
      setSending(false);
    }
  }

  return (
    <Composer
      text={text}
      onText={setText}
      files={files}
      onFiles={setFiles}
      onSend={submit}
      accept={CHAT_FILE_TYPES}
      refusal="This reads images and PDFs."
      label="What do you need?"
      placeholder="What do you need? A dinner booked, a desk found, a trip planned"
      sendLabel="Start"
      canSend={!sending && text.trim() !== ""}
      status={sending ? "Starting…" : error ? <span className="text-red-700 dark:text-red-300">{error}</span> : undefined}
    />
  );
}
