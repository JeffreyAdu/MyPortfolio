import type { AgentState } from "./types";
import "./ask-jeffrey.css";

interface Props {
  state: AgentState;
  size?: "sm" | "lg";
}

/**
 * PLACEHOLDER for the illustrated 2D Jeffrey character.
 *
 * Swap the inner SVG for a Rive canvas later; keep the contract:
 *   - `state` drives idle / listening / thinking / speaking animation
 *   - purely decorative (aria-hidden); state is announced by the parent
 *   - must render a meaningful static frame with reduced motion or no JS
 */
export default function Avatar({ state, size = "lg" }: Props) {
  return (
    <div className={`aj-avatar aj-avatar--${size}`} data-state={state} aria-hidden="true">
      <svg viewBox="0 0 200 200" className="aj-avatar__figure">
        {/* orbit used by "thinking" */}
        <circle className="aj-orbit" cx="100" cy="92" r="70" />
        {/* head + shoulders, single-weight line art */}
        <circle className="aj-line" cx="100" cy="78" r="30" />
        <path className="aj-line" d="M42 176c6-32 30-50 58-50s52 18 58 50" />
        {/* collar hint */}
        <path className="aj-line aj-line--thin" d="M88 128l12 14 12-14" />
      </svg>

      {/* voice meter: listening = input, speaking = output */}
      <div className="aj-meter">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} style={{ ["--i" as string]: i }} />
        ))}
      </div>

      <span className="aj-avatar__badge">JA</span>
    </div>
  );
}
