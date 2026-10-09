/**
 * Structured profile data for /about and the homepage experience signal.
 * Sourced from the résumé (public/files/jeffrey-adu-resume.pdf).
 */

export interface Role {
  title: string;
  org: string;
  period: string;
  summary: string;
  /** Matching project case study, if one exists. */
  project?: string;
}

export const experience: Role[] = [
  {
    title: "Founder & Lead Developer",
    org: "Genertiaa — Learnly AI",
    period: "2024 — Present",
    summary:
      "Building an AI assessment platform: agentic quiz generation, automated grading and asynchronous ingestion of course material.",
    project: "learnly-ai",
  },
  {
    title: "Mobile Developer",
    org: "CPG — Magnet Logger",
    period: "2026 — Present",
    summary:
      "Re-architecting an academic prototype into a production Expo / React Native app with client-owned infrastructure.",
    project: "magnet-logger",
  },
  {
    title: "Software Developer",
    org: "ClauseGuard",
    period: "2025 — Present",
    summary: "AI contract review: FastAPI and LLM analysis behind a Vue 3 interface.",
    project: "clauseguard",
  },
  {
    title: "Software Developer",
    org: "Algonquin College × Cheetah Networks",
    period: "2025",
    summary:
      "Multi-device LTE/5G measurement on Android: SDK integration, device coordination and automatic test recovery.",
    project: "drivemate",
  },
];

export const education = [
  { credential: "Computer Programmer", school: "Algonquin College", period: "2024 — 2025" },
  {
    credential: "BEng (First Class), Petroleum Engineering",
    school: "University of Portsmouth",
    period: "2018 — 2021",
  },
];

/** Capability areas — the "lab" on the homepage. Kept specific, never a buzzword cloud. */
export const capabilities = [
  {
    id: "retrieval",
    title: "Retrieval & ingestion",
    body: "Turning messy documents such as lectures, contracts and transcripts into grounded, retrievable context.",
    evidence: ["Learnly AI", "ClauseGuard"],
    stack: ["FastAPI", "Celery", "Redis", "OpenAI", "Pinecone"],
  },
  {
    id: "agents",
    title: "Agentic workflows",
    body: "Multi-step LLM pipelines where each agent has a clear, well-defined responsibility.",
    evidence: ["Learnly AI", "Podcast Flow"],
    stack: ["CrewAI", "OpenAI Agents"],
  },
  {
    id: "media",
    title: "Media & realtime pipelines",
    body: "Background processing for long-form media and realtime data: segmentation, transcription, production and distribution.",
    evidence: ["Podcast Flow", "DriveMate"],
    stack: ["FFmpeg", "BullMQ", "Node.js"],
  },
  {
    id: "product",
    title: "Product engineering",
    body: "Full-stack ownership from architecture to deployment and handover, across web and mobile.",
    evidence: ["Magnet Logger", "Jarvis"],
    stack: ["TypeScript", "Vue / Nuxt", "React Native", "Supabase", "Postgres"],
  },
];

export const skills = {
  Languages: ["Python", "TypeScript", "JavaScript", "Java"],
  "AI & data": ["OpenAI API", "CrewAI", "Pinecone", "RAG pipelines"],
  Backend: ["FastAPI", "Node / Express", "Celery", "BullMQ", "Redis", "REST APIs"],
  Frontend: ["Vue / Nuxt", "React", "React Native / Expo"],
  "Data & infra": ["PostgreSQL", "Supabase", "MongoDB", "Render", "Git"],
};
