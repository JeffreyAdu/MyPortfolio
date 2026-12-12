import type { CSSProperties } from "react";
import "./system-canvas.css";

/**
 * Hero artifact: documents → ingestion → vector index → agent → grounded answer.
 * Cards are HTML (crisp, themeable). Connectors are an SVG layer underneath.
 * Motion is CSS-only and switched off under prefers-reduced-motion.
 * The whole thing is exposed to assistive tech as a single described image.
 */
interface SystemCanvasProps {
  className?: string;
}

const description =
  "Diagram of a retrieval system. Source documents (a lecture PDF, a contract and a podcast episode) are ingested, chunked and embedded into a vector index. An agent plans a query, retrieves the most relevant chunks, reasons over them and verifies its citations, then returns an answer that cites its sources.";

// 12 × 6 index matrix; a few cells are "retrieved".
const cells = Array.from({ length: 72 }, (_, i) => i);
const hits = new Set([9, 22, 23, 37, 50, 63]);

const cssVar = (name: string, value: string | number) => ({ [name]: value }) as CSSProperties;

export function SystemCanvas({ className }: SystemCanvasProps) {
  return (
    <div className={className ? `canvas ${className}` : "canvas"} role="img" aria-label={description}>
      <svg className="wires" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path className="wire" d="M40 18 C 45 18, 45 15, 50 15"></path>
        <path className="wire" d="M76 23 C 76 28, 76 30, 76 34"></path>
        <path className="wire" d="M72 63 C 72 67, 60 67, 52 67"></path>
        <path className="wire" d="M28 78 C 28 87, 36 88, 46 88"></path>
        <path className="packet p1" d="M40 18 C 45 18, 45 15, 50 15"></path>
        <path className="packet p2" d="M76 23 C 76 28, 76 30, 76 34"></path>
        <path className="packet p3" d="M72 63 C 72 67, 60 67, 52 67"></path>
        <path className="packet p4" d="M28 78 C 28 87, 36 88, 46 88"></path>
      </svg>

      {/* Sources */}
      <div className="card sources">
        <p className="label">sources</p>
        <ul>
          <li>
            <span className="ext">pdf</span>lecture-07.pdf<span className="meta">42 pp</span>
          </li>
          <li>
            <span className="ext">doc</span>msa-2026.docx<span className="meta">18 cl.</span>
          </li>
          <li>
            <span className="ext">mp3</span>ep-118.mp3<span className="meta">1:12</span>
          </li>
        </ul>
      </div>

      {/* Ingestion */}
      <div className="card ingest">
        <p className="label">
          ingest <span className="dim">· worker</span>
        </p>
        <p className="steps">
          <span>parse</span>
          <span>chunk</span>
          <span>embed</span>
        </p>
        <div className="bar">
          <span></span>
        </div>
      </div>

      {/* Index */}
      <div className="card index">
        <p className="label">
          vector index <span className="dim">· k=6</span>
        </p>
        <div className="matrix">
          {cells.map((i) => (
            <span
              key={i}
              className={hits.has(i) ? "hit" : undefined}
              style={cssVar("--d", `${(i % 12) * 0.08}s`)}
            />
          ))}
        </div>
      </div>

      {/* Agent trace */}
      <div className="card trace">
        <p className="label">agent trace</p>
        <ol>
          <li style={cssVar("--l", 0)}>
            <b>plan</b>
            <span>retrieve(context, k=6)</span>
          </li>
          <li style={cssVar("--l", 1)}>
            <b>retrieve</b>
            <span>6 chunks · 0.84 sim</span>
          </li>
          <li style={cssVar("--l", 2)}>
            <b>reason</b>
            <span>draft · 2 sources</span>
          </li>
          <li style={cssVar("--l", 3)}>
            <b>verify</b>
            <span className="ok">citations ✓</span>
          </li>
        </ol>
      </div>

      {/* Answer */}
      <div className="card answer">
        <p className="label">answer</p>
        <span className="line w90"></span>
        <span className="line w75"></span>
        <span className="line w55"></span>
        <p className="cites">
          <span>[1] lecture-07 · p.14</span>
          <span>[2] cl. 9.2</span>
        </p>
      </div>
    </div>
  );
}
