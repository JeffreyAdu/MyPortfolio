/**
 * Brand marks as SVG strings. Rasterised at build time (sharp) for the
 * favicon PNGs and the default social card, so no binary assets are checked in.
 */

const INK = "#17171b";
const PAPER = "#f5f3ee";
const ACCENT = "#e2481b";

export function monogramSvg(size: number, radius = size * 0.22) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${(radius / size) * 64}" fill="${INK}"/>
  <text x="32" y="41" text-anchor="middle" font-family="Consolas, 'Courier New', monospace" font-size="24" font-weight="700" fill="${PAPER}" letter-spacing="-1">JA</text>
  <rect x="14" y="49" width="10" height="3" rx="1.5" fill="${ACCENT}"/>
</svg>`;
}

export function socialCardSvg({
  title,
  subtitle,
  kicker,
}: {
  title: string;
  subtitle: string;
  kicker: string;
}) {
  const dots = Array.from({ length: 28 * 15 }, (_, i) => {
    const x = 20 + (i % 28) * 44;
    const y = 20 + Math.floor(i / 28) * 44;
    return `<circle cx="${x}" cy="${y}" r="1.4" fill="${INK}" fill-opacity="0.12"/>`;
  }).join("");

  // A tiny pipeline glyph echoing the hero diagram.
  const nodes = ["sources", "ingest", "index", "agent", "answer"]
    .map((label, i) => {
      const x = 80 + i * 210;
      const active = i === 3;
      return `<g>
        <rect x="${x}" y="470" width="170" height="64" rx="12" fill="${active ? "#fff4ef" : "#fbfaf7"}" stroke="${active ? ACCENT : "#bfbab0"}" stroke-width="2"/>
        <text x="${x + 20}" y="510" font-family="Consolas, 'Courier New', monospace" font-size="22" fill="${active ? "#b0350c" : "#4f4f58"}">${label}</text>
        ${i < 4 ? `<line x1="${x + 172}" y1="502" x2="${x + 208}" y2="502" stroke="#bfbab0" stroke-width="2" stroke-dasharray="4 4"/>` : ""}
      </g>`;
    })
    .join("");

  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${PAPER}"/>
  ${dots}
  <rect x="80" y="80" width="56" height="56" rx="12" fill="${INK}"/>
  <text x="108" y="117" text-anchor="middle" font-family="Consolas, 'Courier New', monospace" font-size="22" font-weight="700" fill="${PAPER}">JA</text>
  <text x="160" y="117" font-family="Consolas, 'Courier New', monospace" font-size="22" fill="#696973" letter-spacing="1">${esc(kicker.toUpperCase())}</text>
  <text x="80" y="250" font-family="'Segoe UI', Helvetica, Arial, sans-serif" font-size="84" font-weight="700" fill="${INK}" letter-spacing="-3">${esc(title)}</text>
  <text x="80" y="320" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="38" fill="#4f4f58">${esc(subtitle)}</text>
  <rect x="80" y="370" width="64" height="5" rx="2.5" fill="${ACCENT}"/>
  ${nodes}
</svg>`;
}
