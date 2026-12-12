"use client";
/**
 * Development only: the approved workstation concept as a full-viewport visual
 * reference, framed by the authored camera shots of the scene spec. It is not
 * the studio and never ships: Studio.tsx loads it behind import.meta.env.DEV,
 * so production builds contain neither this module nor the image.
 *
 * Temporary. It goes away when the assembled Rive environment replaces it.
 */
import { useEffect, useMemo, useState } from "react";
import conceptUrl from "../../../../art/studio/environment/workstation/reference/workstation-concept.png?url";
import scene from "../../../../art/studio/environment/workstation/scene.json";
import { cssTransform, fitShot, rectFor, type Shot } from "../engine/camera.ts";
import "./scene-reference.css";

const shots = scene.camera.shots as unknown as Shot[];
const canvas = { width: scene.canvas.width, height: scene.canvas.height };
const HIDDEN_KEY = "studio.sceneReference.hidden";

export default function SceneReference() {
  const [hidden, setHidden] = useState(true);
  const [shotId, setShotId] = useState(shots[0]!.id);
  const [view, setView] = useState({ width: 1920, height: 1080 });

  useEffect(() => {
    setHidden(sessionStorage.getItem(HIDDEN_KEY) === "1");
    const onResize = () => setView({ width: window.innerWidth, height: window.innerHeight });
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      if (e.key === "Escape" && !hidden) hide(true);
      const n = Number(e.key);
      if (!hidden && n >= 1 && n <= shots.length) setShotId(shots[n - 1]!.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function hide(value: boolean) {
    sessionStorage.setItem(HIDDEN_KEY, value ? "1" : "0");
    setHidden(value);
  }

  const transform = useMemo(() => {
    const shot = shots.find((s) => s.id === shotId)!;
    return cssTransform(fitShot(rectFor(shot, view), view, canvas), view);
  }, [shotId, view]);

  if (hidden) {
    return (
      <button type="button" className="scene-ref-show" onClick={() => hide(false)}>
        Show scene reference
      </button>
    );
  }

  return (
    <div className="scene-ref" role="dialog" aria-modal="false" aria-label="Workstation scene reference (development only)">
      <div
        className="scene-ref-canvas"
        style={{
          width: canvas.width,
          height: canvas.height,
          transform,
          transitionDuration: `${scene.camera.transition.durationMs}ms`,
          transitionTimingFunction: scene.camera.transition.easing,
        }}
      >
        <img src={conceptUrl} alt="Approved workstation concept artwork" draggable={false} />
      </div>
      <div className="scene-ref-bar">
        <span className="scene-ref-label">Approved concept · reference only</span>
        <span className="scene-ref-shots" role="group" aria-label="Camera shot">
          {shots.map((s, i) => (
            <button key={s.id} type="button" aria-pressed={s.id === shotId} onClick={() => setShotId(s.id)} title={`${s.id} (${i + 1})`}>
              {s.id}
            </button>
          ))}
        </span>
        <button type="button" onClick={() => hide(true)}>
          Hide
        </button>
      </div>
    </div>
  );
}
