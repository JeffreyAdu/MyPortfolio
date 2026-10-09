import type {
  AgentState,
  AskJeffreySession,
  ContextArtifact,
  KnowledgeDoc,
  SessionEventMap,
  Turn,
} from "./types";

/**
 * Text-only stand-in for the realtime session.
 *
 * It does NOT pretend to be an AI: it runs a keyword search over the site's
 * public content and says so plainly, returning the matches as citations and
 * context artifacts. That exercises the whole UI contract (states, transcript,
 * citations, artifacts) ahead of the real voice pipeline.
 */
export function createPreviewSession(knowledge: KnowledgeDoc[]): AskJeffreySession {
  const listeners = new Map<keyof SessionEventMap, Set<(p: never) => void>>();
  let seq = 0;

  function emit<K extends keyof SessionEventMap>(event: K, payload: SessionEventMap[K]) {
    listeners.get(event)?.forEach((l) => (l as (p: SessionEventMap[K]) => void)(payload));
  }
  const setState = (s: AgentState) => emit("state", s);
  const id = () => `t${Date.now().toString(36)}${(seq++).toString(36)}`;

  return {
    capabilities: { voice: false, text: true, interruption: false },

    async connect() {
      setState("idle");
    },

    async disconnect() {
      setState("disconnected");
    },

    async sendText(text) {
      const question = text.trim();
      if (!question) return;

      const visitor: Turn = {
        id: id(),
        role: "visitor",
        text: question,
        final: true,
        at: Date.now(),
      };
      emit("turn", visitor);
      setState("thinking");

      await new Promise((r) => setTimeout(r, 450));

      const matches = search(knowledge, question).slice(0, 3);
      const answer: Turn = {
        id: id(),
        role: "jeffrey",
        final: true,
        at: Date.now(),
        text: matches.length
          ? "I'm not live yet, so I can't answer in my own words. Here's what I found on the site that matches your question:"
          : "I'm not live yet, and I couldn't find a page that matches. Try asking about Learnly AI, retrieval, agents, Podcast Flow or ClauseGuard, or get in touch directly.",
        citations: matches.map((d) => ({ id: d.id, kind: d.kind, title: d.title, href: d.href })),
      };
      emit("turn", answer);
      emit("artifacts", matches.map(toArtifact));
      setState("idle");
    },

    async setMicrophoneEnabled() {
      emit("error", "Voice conversations aren't available yet. Please use the text box.");
    },

    interrupt() {
      setState("idle");
    },

    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      const set = listeners.get(event)!;
      set.add(listener as (p: never) => void);
      return () => set.delete(listener as (p: never) => void);
    },
  };
}

const STOP = new Set(
  "a an and are as at be by can did do does for from has have how i in is it jeffrey me my of on or so tell that the this to was what when where which who why with you your about".split(
    " ",
  ),
);

function search(docs: KnowledgeDoc[], query: string): KnowledgeDoc[] {
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter((t) => t.length > 1 && !STOP.has(t));
  if (!terms.length) return [];

  return docs
    .map((d) => {
      let score = 0;
      for (const t of terms) {
        if (d.title.toLowerCase().includes(t)) score += 3;
        if (d.text.includes(t)) score += 1;
      }
      return { d, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.d);
}

const toArtifact = (d: KnowledgeDoc): ContextArtifact => ({
  id: d.id,
  kind: d.kind,
  title: d.title,
  summary: d.summary,
  href: d.href,
  ...(d.meta ? { meta: d.meta } : {}),
});
