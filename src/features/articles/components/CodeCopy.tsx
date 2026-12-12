"use client";

import { useEffect } from "react";

/**
 * Copy buttons for code blocks in the article body (progressive enhancement).
 * Wraps each `[data-article-body] pre` in a `.code-frame` with a button, and
 * restores the original DOM on unmount so React's tree stays consistent.
 * Renders nothing.
 */
export function CodeCopy() {
  useEffect(() => {
    const undo: (() => void)[] = [];
    document.querySelectorAll<HTMLPreElement>("[data-article-body] pre").forEach((pre) => {
      const frame = document.createElement("div");
      frame.className = "code-frame";
      pre.replaceWith(frame);
      frame.appendChild(pre);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "code-copy";
      btn.textContent = "Copy";
      btn.setAttribute("aria-label", "Copy code to clipboard");
      let timer: ReturnType<typeof setTimeout> | undefined;
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(pre.innerText);
          btn.textContent = "Copied";
        } catch {
          btn.textContent = "Press Ctrl+C";
        }
        clearTimeout(timer);
        timer = setTimeout(() => (btn.textContent = "Copy"), 1600);
      });
      frame.appendChild(btn);
      undo.push(() => {
        clearTimeout(timer);
        if (frame.isConnected) frame.replaceWith(pre);
      });
    });
    return () => undo.forEach((fn) => fn());
  }, []);
  return null;
}
