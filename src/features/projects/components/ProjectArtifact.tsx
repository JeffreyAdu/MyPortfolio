import type { CSSProperties, ReactNode } from "react";
import "./project-artifact.css";

/**
 * Project-specific technical artifact for editorial project features.
 * Each is a small, decorative illustration of what the system actually does;
 * the accessible description is provided via role="img" + aria-label.
 * Unknown slugs fall back to the children (e.g. a cover image).
 */
interface ProjectArtifactProps {
  slug: string;
  children?: ReactNode;
}

// Deterministic pseudo-waveform for Podcast Flow.
const bars = Array.from({ length: 64 }, (_, i) => {
  const v = Math.abs(Math.sin(i * 0.9) * 0.6 + Math.sin(i * 0.23) * 0.4);
  const silent = (i > 13 && i < 18) || (i > 39 && i < 44);
  return { h: silent ? 6 : 14 + Math.round(v * 70), speech: !silent };
});

const cssVar = (name: string, value: string) => ({ [name]: value }) as CSSProperties;

export function ProjectArtifact({ slug, children }: ProjectArtifactProps) {
  if (slug === "learnly-ai") {
    return (
      <div
        className="artifact learnly"
        role="img"
        aria-label="Illustration: a lecture file is split into chunks, the relevant chunks are retrieved, and a multiple-choice quiz question is generated with a reference back to the source page."
      >
        <div className="doc">
          <p className="cap">lecture-07.pdf</p>
          {Array.from({ length: 7 }, (_, i) => (
            <span
              key={i}
              className={i === 2 || i === 5 ? "chunk sel" : "chunk"}
              style={cssVar("--w", `${60 + ((i * 17) % 35)}%`)}
            />
          ))}
        </div>
        <div className="arrow-col" aria-hidden="true">
          <span>chunk</span>
          <span>retrieve</span>
          <span>generate</span>
        </div>
        <div className="quiz">
          <p className="cap">Q3 · multiple choice</p>
          <p className="q">Which mechanism keeps the API responsive during ingestion?</p>
          <ul>
            <li>A · Larger request timeouts</li>
            <li className="correct">B · Background task queue</li>
            <li>C · Client-side parsing</li>
          </ul>
          <p className="src">source · p.14, p.31</p>
        </div>
      </div>
    );
  }

  if (slug === "podcast-flow") {
    return (
      <div
        className="artifact podcast"
        role="img"
        aria-label="Illustration: an audio waveform where voice activity detection marks speech segments and silences; the speech segments become an episode with intro and outro and are published to an RSS feed."
      >
        <p className="cap">episode-118.wav · VAD</p>
        <div className="wave">
          {bars.map((b, i) => (
            <span key={i} className={b.speech ? "speech" : undefined} style={cssVar("--h", `${b.h}%`)} />
          ))}
        </div>
        <div className="segments">
          <span className="seg intro">intro</span>
          <span className="seg">seg 01</span>
          <span className="seg">seg 02</span>
          <span className="seg">seg 03</span>
          <span className="seg intro">outro</span>
        </div>
        <p className="feed">
          <span className="dot" /> rss.xml · item published
        </p>
      </div>
    );
  }

  if (slug === "clauseguard") {
    return (
      <div
        className="artifact clause"
        role="img"
        aria-label="Illustration: contract clauses with two flagged as risky — an auto-renewal clause and a one-sided termination clause — and one flagged for a missing signature."
      >
        <p className="cap">services-agreement.pdf · 18 clauses</p>
        <ol>
          <li>
            <span className="n">4.1</span>The term of this agreement is 24 months…
          </li>
          <li className="risk">
            <span className="n">7.3</span>This agreement renews automatically unless…
            <em>auto-renewal</em>
          </li>
          <li>
            <span className="n">8.0</span>Payment terms are net 30 days…
          </li>
          <li className="risk">
            <span className="n">9.2</span>Provider may terminate at any time without…
            <em>one-sided</em>
          </li>
          <li className="warn">
            <span className="n">—</span>Signature block: counter-party
            <em>missing</em>
          </li>
        </ol>
      </div>
    );
  }

  return <>{children}</>;
}
