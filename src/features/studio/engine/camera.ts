/**
 * Authored camera shots (art/studio/environment/<scene>/scene.json → camera.shots).
 *
 * A shot is a rectangle on the master canvas: one for landscape viewports and
 * one for portrait. The camera fits the chosen rectangle into whatever part of
 * the scene is visible, never shows past the canvas edge, and eases between
 * shots. The same numbers drive Rive (worldX/worldY/zoom on the Env artboard)
 * and the development reference view (a CSS transform). Coordinates come from
 * the authored spec only, never from code or the LLM.
 */

/** [x, y, width, height] in master-canvas pixels. */
export type Rect = readonly [number, number, number, number];

export interface Shot {
  id: string;
  landscape: Rect;
  portrait: Rect;
}

export interface Size {
  width: number;
  height: number;
}

/** Centre of the view in canvas units, and view units per canvas unit. */
export interface CameraPose {
  cx: number;
  cy: number;
  scale: number;
}

/** Viewports narrower than this aspect ratio use a shot's portrait rectangle. */
export const PORTRAIT_BELOW_ASPECT = 4 / 3;

export function rectFor(shot: Shot, view: Size): Rect {
  return view.width / view.height < PORTRAIT_BELOW_ASPECT ? shot.portrait : shot.landscape;
}

/**
 * Pose that shows `rect` as large as possible inside `view`, while the view
 * stays entirely on the canvas (so no edge of the painting is ever revealed).
 */
export function fitShot(rect: Rect, view: Size, canvas: Size): CameraPose {
  const [x, y, w, h] = rect;
  const cover = Math.max(view.width / canvas.width, view.height / canvas.height);
  const scale = Math.max(Math.min(view.width / w, view.height / h), cover);
  const halfW = view.width / scale / 2;
  const halfH = view.height / scale / 2;
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  return {
    cx: clamp(x + w / 2, halfW, canvas.width - halfW),
    cy: clamp(y + h / 2, halfH, canvas.height - halfH),
    scale,
  };
}

/** CSS transform placing a canvas-sized element so that `pose` fills a `view`-sized box. */
export function cssTransform(pose: CameraPose, view: Size): string {
  const tx = view.width / 2 - pose.cx * pose.scale;
  const ty = view.height / 2 - pose.cy * pose.scale;
  return `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${pose.scale.toFixed(5)})`;
}

/**
 * Values for the Env artboard's view model. `unitsPerMaster` converts master px
 * to artboard units (0.5 for a 1920×1080 artboard over a 3840×2160 canvas).
 * `view` is the visible part of the artboard in artboard units (Fit.Cover crops it).
 */
export function riveCamera(
  rect: Rect,
  view: Size,
  artboard: Size,
  unitsPerMaster: number,
): { worldX: number; worldY: number; zoom: number } {
  const r: Rect = [rect[0] * unitsPerMaster, rect[1] * unitsPerMaster, rect[2] * unitsPerMaster, rect[3] * unitsPerMaster];
  const pose = fitShot(r, view, artboard);
  const establishing = Math.max(view.width / artboard.width, view.height / artboard.height);
  return { worldX: -pose.cx, worldY: -pose.cy, zoom: pose.scale / establishing };
}

/** Visible part of a Fit.Cover artboard for a viewport, in artboard units. */
export function coverView(viewport: Size, artboard: Size): Size {
  const s = Math.max(viewport.width / artboard.width, viewport.height / artboard.height);
  return { width: viewport.width / s, height: viewport.height / s };
}

/** cubic-bezier(x1, y1, x2, y2) easing, as in CSS. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const bez = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (bez(x1, x2, mid) < x) lo = mid;
      else hi = mid;
    }
    return bez(y1, y2, (lo + hi) / 2);
  };
}

/** Pose between two shots, `t` already eased. Zoom interpolates geometrically so pans feel even. */
export function lerpPose(a: CameraPose, b: CameraPose, t: number): CameraPose {
  return {
    cx: a.cx + (b.cx - a.cx) * t,
    cy: a.cy + (b.cy - a.cy) * t,
    scale: a.scale * (b.scale / a.scale) ** t,
  };
}
