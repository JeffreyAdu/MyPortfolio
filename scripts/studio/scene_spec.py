#!/usr/bin/env python3
"""Validate a scene specification and render its production aids.

    python scripts/studio/scene_spec.py art/studio/environment/workstation

Reads <dir>/scene.json and <dir>/<reference.file>, then writes:
  reference/guides.jpg      perspective guides, depth bands, spots, paths, anchors, hotspots
  reference/shots.jpg       camera shots (landscape solid, portrait dashed)
  reference/asset-map.jpg   every asset box, coloured by band
  reference/crops/<id>.jpg  the reference cut to each asset box (what the asset must match)
  ASSET_INVENTORY.md        the asset list for production, generated from scene.json

Needs Pillow. Generated files are committed so they can be read without running this.
Exit code 1 if the specification is inconsistent.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

BAND_COLOURS = {
    "exterior": (120, 190, 255), "far": (150, 150, 255), "back": (200, 200, 200), "floor": (190, 150, 110),
    "mid": (255, 200, 60), "character": (255, 255, 255), "fg": (255, 90, 90), "content": (90, 255, 160),
    "fx": (255, 120, 255),
}


def font(size: int):
    for name in ("arial.ttf", "DejaVuSans.ttf", "Helvetica.ttc"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def validate(scene: dict) -> list[str]:
    errors: list[str] = []
    W, H = scene["canvas"]["width"], scene["canvas"]["height"]
    bands = {b["id"] for b in scene["bands"]}
    ids: set[str] = set()
    for a in scene["assets"]:
        i = a["id"]
        if i in ids:
            errors.append(f"duplicate asset id {i}")
        ids.add(i)
        if a["band"] not in bands:
            errors.append(f"{i}: unknown band {a['band']}")
        x, y, w, h = a["box"]
        if w <= 0 or h <= 0 or x < 0 or y < 0 or x + w > W or y + h > H:
            errors.append(f"{i}: box {a['box']} outside the {W}x{H} canvas")
        if not i.replace("_", "").isalnum() or i != i.lower():
            errors.append(f"{i}: id must be lowercase ASCII with underscores")
        if "states" in a and set(a.get("files", {})) != set(a["states"]):
            errors.append(f"{i}: files do not match states")
        if "states" not in a and "file" not in a:
            errors.append(f"{i}: no file")
    per = scene["perspective"]
    k = per["characterHeightM"] / per["cameraHeightM"]
    for s in scene["spots"]:
        want = round(k * (s["floor"][1] - per["horizonY"]))
        if abs(s["characterHeightPx"] - want) > 2:
            errors.append(f"spot {s['id']}: characterHeightPx {s['characterHeightPx']}, perspective gives {want}")
    spots = {s["id"] for s in scene["spots"]}
    for p in scene["paths"]:
        for end in (p["from"], p["to"]):
            if end not in spots:
                errors.append(f"path {p['from']}->{p['to']}: unknown spot {end}")
    for s in scene["camera"]["shots"]:
        for k in ("landscape", "portrait"):
            x, y, w, h = s[k]
            if x < 0 or y < 0 or x + w > W + 1 or y + h > H + 1:
                errors.append(f"shot {s['id']}: {k} rectangle outside the canvas")
    return errors


def render(dirpath: Path, scene: dict) -> None:
    ref_path = dirpath / scene["reference"]["file"]
    ref = Image.open(ref_path).convert("RGB")
    k = scene["reference"]["toMaster"]
    W, H = scene["canvas"]["width"], scene["canvas"]["height"]
    out_w = 1920
    s = out_w / W  # master px -> overlay px

    def P(p):
        return (p[0] * s, p[1] * s)

    def B(b):
        return (b[0] * s, b[1] * s, (b[0] + b[2]) * s, (b[1] + b[3]) * s)

    base = ref.resize((out_w, round(H * s)), Image.LANCZOS)
    f_small, f_med = font(13), font(17)
    outdir = dirpath / "reference"

    # guides
    im = base.copy()
    d = ImageDraw.Draw(im, "RGBA")
    per = scene["perspective"]
    hy = per["horizonY"] * s
    vl, vr = P(per["vanishingLeft"]), P(per["vanishingRight"])
    # fan: rays from each vanishing point through evenly spaced points on the frame edge opposite it
    for t in range(-30, 31):
        y = hy + t * 40
        d.line([vl, (im.width, y)], fill=(0, 220, 255, 70), width=1)
        d.line([vr, (0, y)], fill=(255, 0, 220, 70), width=1)
    d.line([(0, hy), (im.width, hy)], fill=(255, 40, 40, 255), width=3)
    d.text((8, hy - 22), f"horizon y={per['horizonY']}  VPL {per['vanishingLeft']}  VPR {per['vanishingRight']} (master px)",
           fill=(255, 255, 255, 255), font=f_med, stroke_width=2, stroke_fill=(0, 0, 0, 255))
    for p in scene["paths"]:
        pts = [P(q) for q in p["points"]]
        d.line(pts, fill=(80, 255, 120, 230), width=4, joint="curve")
    for sp in scene["spots"]:
        x, y = P(sp["floor"])
        hpx = sp["characterHeightPx"] * s
        d.rectangle((x - hpx * 0.13, y - hpx, x + hpx * 0.13, y), outline=(255, 255, 255, 220), width=2)
        d.ellipse((x - 7, y - 4, x + 7, y + 4), fill=(80, 255, 120, 255))
        d.text((x + hpx * 0.15, y - 18), f"spot:{sp['id']}", fill=(255, 255, 255, 255), font=f_small, stroke_width=2,
               stroke_fill=(0, 0, 0, 255))
    for an in scene["anchors"]:
        x, y = P(an["point"])
        d.line([(x - 8, y), (x + 8, y)], fill=(255, 230, 0, 255), width=2)
        d.line([(x, y - 8), (x, y + 8)], fill=(255, 230, 0, 255), width=2)
        d.text((x + 9, y + 2), an["id"], fill=(255, 230, 0, 255), font=f_small, stroke_width=2, stroke_fill=(0, 0, 0, 255))
    for hs in scene["hotspots"]:
        d.rectangle(B(hs["box"]), outline=(0, 255, 255, 200), width=2)
        x0, y0, *_ = B(hs["box"])
        d.text((x0 + 4, y0 + 4), f"hotspot:{hs['id']}", fill=(0, 255, 255, 255), font=f_small, stroke_width=2,
               stroke_fill=(0, 0, 0, 255))
    d.text((8, im.height - 24), f"white boxes: Jeffrey's height ({per['characterHeightM']:.2f} m) at each spot.  green: walk paths.  yellow: anchors.",
           fill=(255, 255, 255, 255), font=f_med, stroke_width=2, stroke_fill=(0, 0, 0, 255))
    im.save(outdir / "guides.jpg", quality=88)

    # shots
    im = base.copy()
    d = ImageDraw.Draw(im, "RGBA")
    palette = [(255, 255, 255), (255, 200, 60), (90, 255, 160), (120, 190, 255), (255, 120, 255)]
    for n, sh in enumerate(scene["camera"]["shots"]):
        c = palette[n % len(palette)]
        d.rectangle(B(sh["landscape"]), outline=c + (255,), width=3)
        x0, y0, x1, y1 = B(sh["portrait"])
        for yy in range(int(y0), int(y1), 14):
            d.line([(x0, yy), (x0, yy + 7)], fill=c + (255,), width=2)
            d.line([(x1, yy), (x1, yy + 7)], fill=c + (255,), width=2)
        for xx in range(int(x0), int(x1), 14):
            d.line([(xx, y0), (xx + 7, y0)], fill=c + (255,), width=2)
            d.line([(xx, y1), (xx + 7, y1)], fill=c + (255,), width=2)
        lx, ly, *_ = B(sh["landscape"])
        d.text((lx + 6, ly + 6 + 0 * n), sh["id"], fill=c + (255,), font=f_med, stroke_width=2, stroke_fill=(0, 0, 0, 255))
    im.save(outdir / "shots.jpg", quality=88)

    # asset map
    im = base.copy()
    d = ImageDraw.Draw(im, "RGBA")
    order = {b["id"]: b["order"] for b in scene["bands"]}
    for a in sorted(scene["assets"], key=lambda a: order[a["band"]]):
        x, y, w, h = a["box"]
        if w >= W * 0.95 and h >= H * 0.95:
            continue  # full-frame assets are listed, not boxed
        c = BAND_COLOURS.get(a["band"], (255, 255, 255))
        d.rectangle(B(a["box"]), outline=c + (255,), width=2)
        x0, y0, *_ = B(a["box"])
        d.text((x0 + 3, y0 + 2), a["id"], fill=c + (255,), font=f_small, stroke_width=2, stroke_fill=(0, 0, 0, 255))
    full = [a["id"] for a in scene["assets"] if a["box"][2] >= W * 0.95 and a["box"][3] >= H * 0.95]
    d.text((8, im.height - 24), "full-frame: " + ", ".join(full), fill=(255, 255, 255, 255), font=f_med, stroke_width=2,
           stroke_fill=(0, 0, 0, 255))
    im.save(outdir / "asset-map.jpg", quality=88)

    # crops (reference resolution: the reference is smaller than the master canvas)
    cdir = outdir / "crops"
    cdir.mkdir(exist_ok=True)
    for old in cdir.glob("*.jpg"):
        old.unlink()
    for a in scene["assets"]:
        x, y, w, h = a["box"]
        box = (round(x / k), round(y / k), min(ref.width, round((x + w) / k)), min(ref.height, round((y + h) / k)))
        ref.crop(box).save(cdir / f"{a['id']}.jpg", quality=92)

    # inventory
    lines = [
        f"# {scene['scene'].capitalize()}: asset inventory",
        "",
        "Generated from `scene.json` by `scripts/studio/scene_spec.py`. Do not edit by hand; edit `scene.json` and re-run.",
        "",
        f"Master canvas {W}x{H} px, sRGB. Each asset is delivered at exactly the listed size, so that placed at (x, y) it lines up "
        "with the reference. `reference/crops/<id>.jpg` shows what each asset must match (cut from the reference, which is "
        f"{ref.width}x{ref.height}; deliver at master size, not crop size).",
        "",
        "| # | id | band | x, y | size (px) | format | states | what it is | notes |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for n, a in enumerate(sorted(scene["assets"], key=lambda a: (order[a["band"]], a["id"])), 1):
        x, y, w, h = a["box"]
        notes = "; ".join(v for v in (
            a.get("paintComplete"), a.get("interactive"), a.get("animation") and f"animation: {a['animation']}",
            a.get("blend") and f"blend: {a['blend']}", a.get("occludesCharacter") and f"occludes character: {a['occludesCharacter']}",
            a.get("notes"), (not a.get("transparent", True)) and "opaque",
        ) if v)
        lines.append(f"| {n} | `{a['id']}` | {a['band']} | {x}, {y} | {w}x{h} | {a['format']} | "
                     f"{', '.join(a.get('states', [])) or '-'} | {a['description']} | {notes} |")
    lines += ["", f"{len(scene['assets'])} assets."]
    (dirpath / "ASSET_INVENTORY.md").write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    dirpath = Path(sys.argv[1])
    scene = json.loads((dirpath / "scene.json").read_text(encoding="utf-8"))
    errors = validate(scene)
    for e in errors:
        print("error:", e)
    if errors:
        return 1
    render(dirpath, scene)
    print(f"ok: {len(scene['assets'])} assets, {len(scene['spots'])} spots, {len(scene['camera']['shots'])} shots")
    return 0


if __name__ == "__main__":
    sys.exit(main())
