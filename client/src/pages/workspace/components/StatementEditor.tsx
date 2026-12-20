import { useCallback, useEffect, useRef, useState } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import { TRPCClientError } from "@trpc/client";
import { trpc, type AppRouter } from "@/lib/trpc";
import {
  minimumAnswer,
  questionKeys,
  statementLimit,
  statementProgress,
  type Statement,
} from "@shared/ucas";
import { Button } from "./controls";

export type Draft = inferRouterOutputs<AppRouter>["ucas"]["list"][number];

const questions = {
  motivation: {
    prompt: "Why do you want to study this course or subject?",
    guidance:
      "Describe a question, book or experience that sparked your interest. Explain what you explored next and how the course fits your ambitions.",
  },
  studies: {
    prompt:
      "How have your qualifications and studies helped you to prepare for this course or subject?",
    guidance:
      "Choose a topic or project from your studies. Explain a skill you developed and how you will use it on the course. Your qualifications are already listed elsewhere.",
  },
  experience: {
    prompt:
      "What else have you done to prepare outside of education, and why are these experiences useful?",
    guidance:
      "Consider work, volunteering, caring responsibilities or an independent interest. Reflect on what you learned and how it prepares you for this subject.",
  },
};

type Status =
  | "Saved"
  | "Unsaved changes"
  | "Saving…"
  | "Save failed"
  | "Draft changed elsewhere"
  | "Enter a draft name";

export function StatementEditor({
  draft,
  back,
}: {
  draft: Draft;
  back: () => void;
}) {
  const { client } = trpc.useUtils();
  const [text, setText] = useState<Statement>(() => ({
    title: draft.title,
    motivation: draft.motivation,
    studies: draft.studies,
    experience: draft.experience,
  }));
  const [status, setStatus] = useState<Status>("Saved");
  const [notice, setNotice] = useState("");
  const pending = useRef<Statement | null>(null);
  const revision = useRef(draft.revision);
  const writing = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  // Serialize autosaves. Typing during a request replaces only the queued snapshot.
  const flush = useCallback(async () => {
    if (writing.current) return;
    writing.current = true;
    try {
      while (pending.current) {
        const content = pending.current;
        if (!content.title.trim()) {
          setStatus("Enter a draft name");
          return;
        }
        setStatus("Saving…");
        const saved = await client.ucas.save.mutate({
          id: draft.id,
          revision: revision.current,
          content,
        });
        revision.current = saved.revision;
        if (pending.current === content) {
          pending.current = null;
          setStatus("Saved");
        }
      }
    } catch (error) {
      window.clearTimeout(timer.current);
      setStatus(
        error instanceof TRPCClientError && error.data?.code === "CONFLICT"
          ? "Draft changed elsewhere"
          : "Save failed"
      );
    } finally {
      writing.current = false;
    }
  }, [client, draft.id]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (pending.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.clearTimeout(timer.current);
      void flush();
    };
  }, [flush]);

  function edit(key: keyof Statement, value: string) {
    const next = { ...text, [key]: value };
    setNotice("");
    setText(next);
    pending.current = next;
    window.clearTimeout(timer.current);
    if (status === "Draft changed elsewhere") return;
    setStatus("Unsaved changes");
    timer.current = window.setTimeout(() => void flush(), 650);
  }

  const { counts, total, ready } = statementProgress(text);
  const over = total > statementLimit;
  const conflict = status === "Draft changed elsewhere";
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        questionKeys.map(key => text[key]).join("\n\n")
      );
      setNotice("Answers copied. Paste each answer into its own UCAS box.");
    } catch {
      setNotice("Clipboard unavailable. Select and copy each answer manually.");
    }
  }
  return (
    <>
      <div className="statement-edit">
        <div className="statement-controls">
          <Button
            variant="secondary"
            disabled={status !== "Saved"}
            onClick={back}
          >
            My drafts
          </Button>
          <label>
            Draft name
            <input
              value={text.title}
              maxLength={80}
              required
              onChange={event => edit("title", event.target.value)}
            />
          </label>
          <span role="status" aria-live="polite">
            {status}
          </span>
          {status === "Save failed" && (
            <Button onClick={() => void flush()}>Try again</Button>
          )}
        </div>
        {conflict && (
          <p role="alert">
            Your edits are still here. Copy them before opening the latest
            version.
            <Button
              onClick={() => {
                if (
                  window.confirm(
                    "Discard these unsaved edits and return to your drafts?"
                  )
                ) {
                  pending.current = null;
                  back();
                }
              }}
            >
              Reload drafts
            </Button>
          </p>
        )}
        <section
          className="statement-progress"
          aria-label="Character count and export"
        >
          <strong
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className={over ? "over-limit" : ""}
          >
            {total.toLocaleString("en-GB")} / 4,000 characters used
          </strong>
          <p>
            {over
              ? "Remove " +
                (total - statementLimit).toLocaleString("en-GB") +
                " characters to fit the limit."
              : "Write at least 350 characters per answer. Spaces and line breaks count."}
          </p>
          <div className="statement-buttons">
            <Button disabled={!ready} onClick={copy}>
              Copy answers
            </Button>
            <Button
              variant="secondary"
              disabled={!ready}
              onClick={() => window.print()}
            >
              Print statement
            </Button>
          </div>
          <p role="status">{notice}</p>
        </section>
        {questionKeys.map((key, index) => {
          const { prompt, guidance } = questions[key];
          return (
            <section key={key} className="statement-question">
              <span>Question {index + 1} of 3</span>
              <h2>
                <label htmlFor={key}>{prompt}</label>
              </h2>
              <details>
                <summary>Guidance for question {index + 1}</summary>
                <p>{guidance}</p>
                <a
                  href="https://www.ucas.com/applying/applying-to-university/writing-your-personal-statement/the-new-personal-statement-for-2026-entry"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Read the UCAS guidance (opens in a new tab)
                </a>
              </details>
              <textarea
                id={key}
                aria-describedby={key + "-count"}
                value={text[key]}
                maxLength={12000}
                rows={7}
                onChange={event => edit(key, event.target.value)}
              />
              <span id={key + "-count"}>
                {counts[index].toLocaleString("en-GB")} characters ·{" "}
                {counts[index] < minimumAnswer
                  ? minimumAnswer - counts[index] + " more needed"
                  : "Minimum reached"}
              </span>
            </section>
          );
        })}
      </div>
      {ready && (
        <article className="statement-print">
          <h1>{text.title}</h1>
          {questionKeys.map(key => (
            <section key={key}>
              <h2>{questions[key].prompt}</h2>
              <p>{text[key]}</p>
            </section>
          ))}
        </article>
      )}
    </>
  );
}
