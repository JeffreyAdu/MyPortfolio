import { describe, expect, it } from "vitest";
import scene from "../../art/studio/environment/workstation/scene.json";
import { coverView, cubicBezier, fitShot, lerpPose, rectFor, riveCamera, type Shot } from "@/features/studio/engine/camera.ts";

const canvas = { width: scene.canvas.width, height: scene.canvas.height };
const shots = scene.camera.shots as unknown as Shot[];
const byId = (id: string) => shots.find((s) => s.id === id)!;

describe("authored camera shots", () => {
  it("establishing at 16:9 shows the whole canvas", () => {
    const pose = fitShot(byId("establishing").landscape, { width: 1920, height: 1080 }, canvas);
    expect(pose).toEqual({ cx: 1920, cy: 1080, scale: 0.5 });
  });

  it("every shot keeps the view on the canvas, at every common viewport", () => {
    for (const view of [
      { width: 1920, height: 1080 },
      { width: 1280, height: 800 },
      { width: 2560, height: 1080 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
    ]) {
      for (const shot of shots) {
        const pose = fitShot(rectFor(shot, view), view, canvas);
        const halfW = view.width / pose.scale / 2;
        const halfH = view.height / pose.scale / 2;
        expect(pose.cx - halfW).toBeGreaterThanOrEqual(-1e-6);
        expect(pose.cy - halfH).toBeGreaterThanOrEqual(-1e-6);
        expect(pose.cx + halfW).toBeLessThanOrEqual(canvas.width + 1e-6);
        expect(pose.cy + halfH).toBeLessThanOrEqual(canvas.height + 1e-6);
      }
    }
  });

  it("uses portrait rectangles on narrow viewports and keeps them fully visible", () => {
    const view = { width: 390, height: 844 };
    const shot = byId("talk");
    expect(rectFor(shot, view)).toBe(shot.portrait);
    const pose = fitShot(shot.portrait, view, canvas);
    const [x, y, w, h] = shot.portrait;
    expect(pose.cx - view.width / pose.scale / 2).toBeLessThanOrEqual(x + 1e-6);
    expect(pose.cx + view.width / pose.scale / 2).toBeGreaterThanOrEqual(x + w - 1e-6);
    expect(pose.cy - view.height / pose.scale / 2).toBeLessThanOrEqual(y + 1e-6);
    expect(pose.cy + view.height / pose.scale / 2).toBeGreaterThanOrEqual(y + h - 1e-6);
  });

  it("never zooms past the spec's maximum at 16:9", () => {
    for (const shot of shots) {
      const pose = fitShot(shot.landscape, { width: 1920, height: 1080 }, canvas);
      expect(pose.scale / 0.5).toBeLessThanOrEqual(scene.camera.maxZoom + 1e-3);
    }
  });

  it("maps to the Rive Env artboard (zoom 1 = establishing)", () => {
    const art = scene.canvas.riveArtboard;
    const artboard = { width: art.width, height: art.height };
    const est = riveCamera(byId("establishing").landscape, coverView({ width: 1920, height: 1080 }, artboard), artboard, art.unitsPerMasterPx);
    expect(est).toEqual({ worldX: -960, worldY: -540, zoom: 1 });
    const desk = riveCamera(byId("desk").landscape, coverView({ width: 1600, height: 900 }, artboard), artboard, art.unitsPerMasterPx);
    expect(desk.zoom).toBeCloseTo(1.6, 3);
    expect(desk.worldX).toBeCloseTo(-600, 3);
  });

  it("eases with the spec's curve and interpolates zoom geometrically", () => {
    const ease = cubicBezier(0.65, 0, 0.35, 1);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5, 3);
    expect(ease(0.25)).toBeLessThan(0.25);
    const mid = lerpPose({ cx: 0, cy: 0, scale: 1 }, { cx: 100, cy: 50, scale: 4 }, 0.5);
    expect(mid).toEqual({ cx: 50, cy: 25, scale: 2 });
  });
});
