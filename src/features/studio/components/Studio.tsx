"use client";
/**
 * Client boundary for the studio. React renders this DOM; once a rig is
 * available the host owns the stage (no React state writes per frame). Rive and
 * Web Audio load only in the browser, after hydration. Nothing plays until the
 * visitor asks.
 *
 * Until approved character art exists (./rig.ts), the studio shows a quiet
 * development state instead of a stand-in character.
 */
import { lazy, Suspense, useEffect, useState } from "react";
import wasmUrl from "@rive-app/webgl2/rive.wasm?url";
import { APPROVED_RIG_URL } from "../rig.ts";
import "./studio.css";

/** Development only: the approved scene concept as a full-viewport reference. Dead code in production builds. */
const SceneReference = import.meta.env.DEV ? lazy(() => import("./SceneReference.tsx")) : null;

declare global {
  interface Window {
    /** Test-only: a fixture rig URL injected by the browser test harness before load. */
    __studioTestRig?: string;
  }
}

export function Studio() {
  // Server and first client render agree (development state); the rig is resolved after hydration.
  const [rig, setRig] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setRig(APPROVED_RIG_URL ?? window.__studioTestRig ?? null);
    if (!APPROVED_RIG_URL && !window.__studioTestRig) document.documentElement.dataset.studio = "development";
  }, []);

  useEffect(() => {
    if (!rig) return;
    let dispose: (() => void) | undefined;
    let cancelled = false;
    void import("../studio-host.ts").then(({ mountStudio }) => {
      if (cancelled) return;
      dispose = mountStudio({ api: "/api", rivUrl: rig, wasmUrl });
      document.documentElement.dataset.studio = "ready";
    });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [rig]);

  const reference =
    SceneReference && mounted ? (
      <Suspense fallback={null}>
        <SceneReference />
      </Suspense>
    ) : null;

  if (!rig) {
    return (
      <section className="studio" aria-labelledby="studio-title">
        <div className="studio-stage studio-pending">
          <div className="studio-pending-copy">
            <p className="studio-kicker">In development</p>
            <h2 id="studio-title" className="studio-pending-title">
              The studio is being built
            </h2>
            <p className="studio-pending-body">
              Jeffrey&apos;s animated studio opens here once the character artwork is finished. Everything it will show is already one click away below.
            </p>
          </div>
        </div>
        {reference}
      </section>
    );
  }

  return (
    <section className="studio" aria-labelledby="studio-title">
      <h2 id="studio-title" className="sr-only">
        Jeffrey&apos;s studio
      </h2>
      <div id="stage" className="studio-stage">
        <canvas id="rive" aria-hidden="true" />
        <div id="monitor" className="studio-monitor" role="status" />
      </div>
      <p id="captions" className="studio-captions" aria-live="off" />
      <div id="sr" className="sr-only" aria-live="polite" />
      <form id="ask" className="studio-ask">
        <label htmlFor="q" className="sr-only">
          Ask the AI version of Jeffrey
        </label>
        <input id="q" type="text" maxLength={500} placeholder="Ask about a project…" autoComplete="off" />
        <button type="submit">Ask</button>
        <button id="mic" type="button" aria-pressed="false">
          Hold to talk
        </button>
        <button id="stop" type="button">
          Stop
        </button>
      </form>
      {reference}
      {import.meta.env.DEV && (
        <details className="studio-diag">
          <summary>Diagnostics (dev only)</summary>
          <p id="state" />
          <table>
            <tbody id="turn" />
          </table>
          <table>
            <tbody id="session" />
          </table>
          <pre id="log" />
        </details>
      )}
    </section>
  );
}
