/**
 * Ask Jeffrey — shared contracts.
 *
 * The UI only talks to an `AskJeffreySession`. Today that's the text-only
 * preview session (preview-session.ts). The realtime version (LiveKit voice,
 * STT → grounded retrieval → LLM → TTS) will implement the same interface,
 * so the page, transcript, captions and avatar don't change.
 */

export type AgentState =
  "disconnected" | "connecting" | "idle" | "listening" | "thinking" | "speaking" | "error";

export interface Citation {
  id: string;
  kind: "project" | "writing" | "page";
  title: string;
  href: string;
}

export interface Turn {
  id: string;
  role: "visitor" | "jeffrey";
  text: string;
  /** False while a streaming transcript/answer is still being produced. */
  final: boolean;
  citations?: Citation[];
  at: number;
}

/** Contextual material shown alongside an answer (project cards, diagrams…). */
export interface ContextArtifact {
  id: string;
  kind: "project" | "writing" | "page";
  title: string;
  summary: string;
  href: string;
  meta?: string;
}

export interface SessionEventMap {
  state: AgentState;
  turn: Turn;
  artifacts: ContextArtifact[];
  error: string;
}

export interface SessionCapabilities {
  voice: boolean;
  text: boolean;
  interruption: boolean;
}

export interface AskJeffreySession {
  readonly capabilities: SessionCapabilities;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  sendText(text: string): Promise<void>;
  setMicrophoneEnabled(enabled: boolean): Promise<void>;
  /** Barge-in: stop the current spoken answer. */
  interrupt(): void;
  on<K extends keyof SessionEventMap>(
    event: K,
    listener: (payload: SessionEventMap[K]) => void,
  ): () => void;
}

/** Public, build-time knowledge the assistant is allowed to ground answers in. */
export interface KnowledgeDoc {
  id: string;
  kind: ContextArtifact["kind"];
  title: string;
  href: string;
  summary: string;
  meta?: string;
  /** Lower-cased searchable text: title, description, technologies, tags. */
  text: string;
}
