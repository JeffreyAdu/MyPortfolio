import { useEffect, useId, useMemo, useRef, useState } from "react";
import Avatar from "./Avatar";
import { createPreviewSession } from "./preview-session";
import type { AgentState, AskJeffreySession, ContextArtifact, KnowledgeDoc, Turn } from "./types";

interface Props {
  knowledge: KnowledgeDoc[];
  suggestions?: string[];
}

const STATE_LABEL: Record<AgentState, string> = {
  disconnected: "Offline",
  connecting: "Connecting…",
  idle: "Ready",
  listening: "Listening…",
  thinking: "Looking through the site…",
  speaking: "Speaking…",
  error: "Something went wrong",
};

/**
 * Ask Jeffrey island. The only React on the site.
 * Talks exclusively to an AskJeffreySession, so the realtime (LiveKit) session
 * can replace the preview session without changing this component's UI.
 */
export default function AskJeffrey({ knowledge, suggestions = [] }: Props) {
  const session: AskJeffreySession = useMemo(() => createPreviewSession(knowledge), [knowledge]);
  const [state, setState] = useState<AgentState>("connecting");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [artifacts, setArtifacts] = useState<ContextArtifact[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const ids = { input: useId(), mic: useId(), status: useId() };

  useEffect(() => {
    const offs = [
      session.on("state", setState),
      session.on("turn", (t) =>
        setTurns((prev) => {
          const i = prev.findIndex((p) => p.id === t.id);
          return i === -1 ? [...prev, t] : prev.map((p) => (p.id === t.id ? t : p));
        }),
      ),
      session.on("artifacts", setArtifacts),
      session.on("error", setNotice),
    ];
    void session.connect();
    return () => {
      offs.forEach((off) => off());
      void session.disconnect();
    };
  }, [session]);

  useEffect(() => {
    const el = logRef.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [turns]);

  const busy = state === "thinking" || state === "connecting";

  async function ask(text: string) {
    if (!text.trim() || busy) return;
    setNotice(null);
    setDraft("");
    await session.sendText(text);
    inputRef.current?.focus();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
      {/* Stage: avatar, state, voice controls */}
      <section aria-label="Jeffrey" className="panel p-4 sm:p-5 lg:col-span-4 lg:self-start">
        <div className="mx-auto max-w-[16rem] lg:max-w-none">
          <Avatar state={state} />
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <p
            id={ids.status}
            role="status"
            className="text-muted flex items-center gap-2 font-mono text-xs"
          >
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${
                state === "idle" ? "bg-signal" : state === "error" ? "bg-accent" : "bg-line-strong"
              }`}
            />
            {STATE_LABEL[state]}
          </p>
          <span className="token">preview · text only</span>
        </div>

        <button
          type="button"
          aria-disabled={!session.capabilities.voice}
          aria-describedby={ids.mic}
          onClick={() => void session.setMicrophoneEnabled(true)}
          className="btn btn-secondary mt-4 w-full justify-center aria-disabled:cursor-not-allowed aria-disabled:opacity-70"
        >
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
          </svg>
          Start voice conversation
        </button>
        <p id={ids.mic} className="text-subtle mt-2 text-xs">
          Voice is coming soon. Text works now, and every voice answer will also appear as text.
        </p>
      </section>

      {/* Conversation */}
      <section aria-label="Conversation" className="flex min-h-[28rem] flex-col lg:col-span-5">
        <div
          ref={logRef}
          role="log"
          aria-live="polite"
          aria-relevant="additions"
          aria-label="Conversation transcript"
          tabIndex={0}
          className="panel flex-1 space-y-5 overflow-y-auto p-4 sm:p-5 lg:max-h-[34rem]"
        >
          {turns.length === 0 ? (
            <div className="text-muted text-sm">
              <p className="text-ink font-medium">
                Ask about my work, the systems I've built, or how I approach problems.
              </p>
              <p className="mt-2">
                This is an early preview. It searches the site and links what it finds. The real
                version will answer in my voice, grounded in the same public material.
              </p>
            </div>
          ) : (
            turns.map((t) => <TurnView key={t.id} turn={t} />)
          )}
        </div>

        {notice && (
          <p
            role="alert"
            className="border-line bg-sunken text-muted mt-3 rounded-lg border px-3 py-2 text-sm"
          >
            {notice}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(draft);
          }}
          className="mt-3"
        >
          <label htmlFor={ids.input} className="eyebrow mb-2 block">
            Ask a question
          </label>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              id={ids.input}
              type="text"
              autoComplete="off"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="How does Learnly handle large lecture files?"
              className="border-line-strong bg-raised text-ink placeholder:text-subtle focus-visible:border-ink min-h-11 w-full min-w-0 rounded-full border px-4 text-[0.9375rem]"
            />
            <button
              type="submit"
              className="btn btn-primary shrink-0"
              disabled={busy || !draft.trim()}
            >
              Ask
            </button>
          </div>
        </form>

        {suggestions.length > 0 && (
          <div className="mt-4">
            <p className="eyebrow mb-2">Try</p>
            <ul className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => void ask(s)}
                    disabled={busy}
                    className="border-line text-muted hover:border-line-strong hover:text-ink rounded-full border px-3 py-1.5 text-left text-sm transition-colors"
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Contextual artifacts */}
      <aside aria-label="Related material" className="lg:col-span-3">
        <p className="eyebrow">Context</p>
        {artifacts.length === 0 ? (
          <p className="text-subtle mt-3 text-sm">
            Projects and articles behind each answer appear here.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {artifacts.map((a) => (
              <li key={a.id}>
                <a
                  href={a.href}
                  className="group border-line bg-raised hover:border-line-strong block rounded-xl border p-4 no-underline transition-colors"
                >
                  <span className="text-subtle font-mono text-[0.6875rem] tracking-wider uppercase">
                    {a.kind}
                    {a.meta ? ` · ${a.meta}` : ""}
                  </span>
                  <span className="text-ink mt-1 block font-medium">
                    {a.title}{" "}
                    <span className="arrow text-subtle" aria-hidden="true">
                      →
                    </span>
                  </span>
                  <span className="text-muted mt-1 block text-sm">{a.summary}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

function TurnView({ turn }: { turn: Turn }) {
  const isJeffrey = turn.role === "jeffrey";
  return (
    <article
      aria-label={isJeffrey ? "Jeffrey" : "You"}
      className={isJeffrey ? "" : "flex justify-end"}
    >
      <div
        className={
          isJeffrey
            ? "max-w-[95%]"
            : "bg-ink text-bg max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 text-[0.9375rem]"
        }
      >
        {isJeffrey && (
          <p className="text-subtle mb-1 font-mono text-[0.6875rem] tracking-wider uppercase">
            Jeffrey
          </p>
        )}
        <p className={isJeffrey ? "text-ink text-[0.9375rem] leading-relaxed" : ""}>{turn.text}</p>
        {isJeffrey && turn.citations && turn.citations.length > 0 && (
          <ol className="mt-3 flex flex-wrap gap-2" aria-label="Sources">
            {turn.citations.map((c, i) => (
              <li key={c.id}>
                <a
                  href={c.href}
                  className="border-line bg-raised text-accent-ink hover:border-accent inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-xs no-underline"
                >
                  <span aria-hidden="true">[{i + 1}]</span>
                  {c.title}
                </a>
              </li>
            ))}
          </ol>
        )}
      </div>
    </article>
  );
}
