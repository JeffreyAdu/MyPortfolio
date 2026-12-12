/**
 * The only module that imports @rive-app. It speaks the rig contract
 * (./rig-contract.ts, CHARACTER_RIG.md §3) and nothing else: no coordinates,
 * bones or animation names, so the production character is a file swap. Writes are deduplicated so the sampler can call every frame.
 */
import { Alignment, Fit, Layout, Rive, RuntimeLoader } from "@rive-app/webgl2";
import type { RiveProps } from "../engine/reducer.ts";
import { GESTURE_TRIGGERS, RIG_CONTRACT, RIG_CONTRACT_PLANNED } from "./rig-contract.ts";

const TRIGGERS: readonly string[] = GESTURE_TRIGGERS;

export interface RiveAdapterOptions {
  canvas: HTMLCanvasElement;
  src: string;
  wasmUrl: string;
  onFps?: (fps: number) => void;
}

export class RiveAdapter {
  private rive: Rive | null = null;
  private last: Partial<RiveProps> & { lookX?: number; lookY?: number } = {};
  private finishedListeners = new Set<() => void>();
  /** performance.now() of every viseme write, for offset measurement. */
  visemeWrites = 0;
  rendering = true;

  static async create(o: RiveAdapterOptions): Promise<RiveAdapter> {
    RuntimeLoader.setWasmUrl(o.wasmUrl);
    const a = new RiveAdapter();
    await new Promise<void>((resolve, reject) => {
      a.rive = new Rive({
        src: o.src,
        canvas: o.canvas,
        artboard: RIG_CONTRACT.artboard,
        stateMachines: RIG_CONTRACT.stateMachine,
        autoplay: true,
        autoBind: true,
        enableSettling: true,
        layout: new Layout({ fit: Fit.Contain, alignment: Alignment.BottomCenter }),
        onLoad: () => {
          a.rive!.resizeDrawingSurfaceToCanvas();
          a.rive!.viewModelInstance?.trigger("gestureFinished")?.on(() => a.finishedListeners.forEach((l) => l()));
          resolve();
        },
        onLoadError: (e) => reject(new Error(String(e?.data ?? "rive load error"))),
      });
    });
    if (o.onFps) a.rive!.enableFPSCounter(o.onFps);
    return a;
  }

  private get vm() {
    return this.rive?.viewModelInstance ?? null;
  }

  set(props: Partial<RiveProps>): void {
    const vm = this.vm;
    if (!vm) return;
    for (const [k, v] of Object.entries(props) as [keyof RiveProps, RiveProps[keyof RiveProps]][]) {
      if (this.last[k] === v) continue;
      (this.last as Record<string, unknown>)[k] = v;
      if (k === "viseme") {
        const p = vm.number("viseme");
        if (p) p.value = v as number;
        this.visemeWrites++;
      } else if (k === "reducedMotion") {
        const p = vm.boolean("reducedMotion");
        if (p) p.value = v as boolean;
      } else {
        const p = vm.enum(k);
        if (p) p.value = v as string;
      }
    }
  }

  look(x: number, y: number): void {
    const vm = this.vm;
    if (!vm || (this.last.lookX === x && this.last.lookY === y)) return;
    this.last.lookX = x;
    this.last.lookY = y;
    const px = vm.number("lookX"), py = vm.number("lookY");
    if (px) px.value = Math.max(-1, Math.min(1, x));
    if (py) py.value = Math.max(-1, Math.min(1, y));
  }

  gesture(name: string): boolean {
    if (!TRIGGERS.includes(name)) return false; // rig has no clip for it yet: skip, never improvise
    this.vm?.trigger(name)?.trigger();
    return true;
  }

  onGestureFinished(l: () => void): () => void {
    this.finishedListeners.add(l);
    return () => this.finishedListeners.delete(l);
  }

  setRendering(active: boolean): void {
    if (!this.rive || this.rendering === active) return;
    this.rendering = active;
    if (active) {
      this.rive.startRendering();
      this.rive.play();
    } else {
      this.rive.pause();
      this.rive.stopRendering();
    }
  }

  resize(): void {
    this.rive?.resizeDrawingSurfaceToCanvas();
  }

  /**
   * Runtime binding check against the loaded file (not just the schema): which
   * required v1 properties are missing or have the wrong enum values, and which
   * planned v2 properties this rig provides.
   */
  bindingReport(): { missing: string[]; enumMismatch: string[]; planned: string[] } {
    const vm = this.vm;
    const has = (name: string, type: string): boolean => {
      if (!vm) return false;
      if (type === "number") return !!vm.number(name);
      if (type === "boolean") return !!vm.boolean(name);
      if (type === "enum") return !!vm.enum(name);
      if (type === "trigger") return !!vm.trigger(name);
      return false;
    };
    const missing: string[] = [];
    const enumMismatch: string[] = [];
    for (const [name, spec] of Object.entries(RIG_CONTRACT.properties)) {
      if (!has(name, spec.type)) { missing.push(name); continue; }
      if (spec.type === "enum") {
        const got = vm!.enum(name)!.values;
        const want = spec.values as readonly string[];
        if (want.some((v) => !got.includes(v))) enumMismatch.push(name);
      }
    }
    const planned = Object.entries(RIG_CONTRACT_PLANNED).filter(([n, s]) => has(n, s.type)).map(([n]) => n);
    return { missing, enumMismatch, planned };
  }

  get settled(): boolean {
    return this.rive?.isSettled ?? false;
  }

  destroy(): void {
    this.rive?.cleanup();
    this.rive = null;
  }
}
