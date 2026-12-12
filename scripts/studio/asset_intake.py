#!/usr/bin/env python3
"""Validate delivered scene assets against scene.json and integrate them one at a time.

    python scripts/studio/asset_intake.py <scene-dir> <file> [<file> ...] [--as <id>[__<state>]] [--max-upscale 1.25]
    python scripts/studio/asset_intake.py <scene-dir> --assemble

Intake (one or more delivered files):
  - identifies the asset from the file name (<id>.png or <id>__<state>.png) or --as;
  - checks format, colour mode, bit depth, colour profile, transparency and size against scene.json;
  - measures alignment against the reference crop (normalised cross-correlation of blurred luminance);
  - conforms the file to its box when it is close but not exact (opaque assets: scale to cover the box and
    crop where the content best matches the reference; transparent assets: resize when the aspect matches);
  - writes assets/<name>.png, intake/<name>.json (checks, measurements, transform) and intake/<name>.jpg
    (reference crop | delivered asset | 50% overlay) for human review.
  Nothing is written for a rejected file.

Assemble: composites every accepted asset in band order over a dimmed reference into reference/assembly.jpg,
and lists accepted assets that rive/scene.rml does not reference yet.

Alignment scores measure placement and composition, not artistic quality: occluded assets (anything seen
behind other objects in the reference) score lower by nature. Art review stays with people.

Needs Pillow and numpy.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageCms, ImageDraw, ImageFilter, ImageFont

FORMATS = {"PNG", "WEBP"}
LOW = 192  # width of the low-resolution alignment images


def font(size: int):
    for name in ("arial.ttf", "DejaVuSans.ttf", "Helvetica.ttc"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


class Intake:
    def __init__(self, scene_dir: Path):
        self.dir = scene_dir
        self.scene = json.loads((scene_dir / "scene.json").read_text(encoding="utf-8"))
        self.assets = {a["id"]: a for a in self.scene["assets"]}
        ref = self.scene["reference"]
        self.k = ref["toMaster"]
        self.reference = Image.open(scene_dir / ref["file"]).convert("RGB")

    # ---- naming -------------------------------------------------------------------------------------

    def identify(self, name: str) -> tuple[dict, str | None]:
        asset_id, _, state = name.partition("__")
        if asset_id not in self.assets:
            raise ValueError(f"unknown asset id '{asset_id}' (see ASSET_INVENTORY.md)")
        a = self.assets[asset_id]
        states = a.get("states")
        if states and state not in states:
            raise ValueError(f"{asset_id} needs a state suffix, one of: {', '.join('__' + s for s in states)}")
        if not states and state:
            raise ValueError(f"{asset_id} has no states; name it {asset_id}.png")
        return a, state or None

    def ref_crop(self, box, margin: float = 0.0) -> tuple[Image.Image, tuple[float, float]]:
        """Reference pixels for a master-px box (plus margin), at master scale. Returns the image and the
        master-px offset of its top-left corner."""
        x, y, w, h = box
        mx, my = w * margin, h * margin
        x0, y0, x1, y1 = x - mx, y - my, x + w + mx, y + h + my
        crop = self.reference.crop((x0 / self.k, y0 / self.k, x1 / self.k, y1 / self.k))
        return crop.resize((round(x1 - x0), round(y1 - y0)), Image.LANCZOS), (x0, y0)

    # ---- checks -------------------------------------------------------------------------------------

    def intake(self, path: Path, name: str, max_upscale: float) -> dict:
        a, state = self.identify(name)
        out_name = f"{a['id']}__{state}" if state else a["id"]
        raw = path.read_bytes()
        checks: list[dict] = []

        def check(cid: str, status: str, detail: str) -> None:
            checks.append({"check": cid, "status": status, "detail": detail})

        im = Image.open(io.BytesIO(raw))
        im.load()
        source = {"file": path.name, "sha256": hashlib.sha256(raw).hexdigest(), "format": im.format,
                  "mode": im.mode, "size": list(im.size)}

        if a["format"] == "svg":
            raise ValueError(f"{a['id']} is an SVG asset; SVG intake is not automated yet")
        if im.format in FORMATS:
            check("format", "pass", im.format)
        else:
            check("format", "fail", f"{im.format}: deliver PNG or WebP")

        # Colour profile: convert to sRGB when a different profile is embedded.
        icc = im.info.get("icc_profile")
        if icc:
            prof = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            desc = ImageCms.getProfileDescription(prof).strip()
            source["icc"] = desc
            if "srgb" in desc.lower().replace(" ", ""):
                check("colour_profile", "pass", desc)
            else:
                mode = "RGBA" if "A" in im.getbands() else "RGB"
                im = ImageCms.profileToProfile(im.convert(mode), prof, ImageCms.createProfile("sRGB"),
                                               outputMode=mode)
                check("colour_profile", "warn", f"embedded '{desc}', converted to sRGB")
        else:
            check("colour_profile", "pass", "untagged, treated as sRGB")

        # Mode and bit depth.
        if im.mode in ("RGB", "RGBA"):
            check("bit_depth", "pass", f"{im.mode}, 8-bit")
        elif im.mode in ("I;16", "I;16B", "I", "F"):
            check("bit_depth", "fail", f"{im.mode}: deliver 8-bit sRGB")
        else:
            check("bit_depth", "warn", f"{im.mode}: converted to 8-bit RGB(A)")
        has_alpha = "A" in im.getbands() or "transparency" in im.info
        im = im.convert("RGBA" if has_alpha else "RGB")

        # Transparency.
        if a["transparent"]:
            if not has_alpha:
                check("transparency", "fail", "asset must have an alpha channel (transparent outside the object)")
            else:
                alpha = np.asarray(im.getchannel("A"))
                clear = float((alpha == 0).mean())
                if clear < 0.01:
                    check("transparency", "fail", "alpha channel present but almost nothing is transparent")
                else:
                    check("transparency", "pass", f"{clear:.0%} fully transparent")
        else:
            if has_alpha and np.asarray(im.getchannel("A")).min() < 255:
                check("transparency", "fail", "asset is specified opaque but has transparent pixels")
            else:
                check("transparency", "pass", "opaque")
                im = im.convert("RGB")

        # Size and conform.
        bx, by, bw, bh = a["box"]
        want = tuple(a.get("deliverSize", (bw, bh)))
        transform = None
        if tuple(im.size) == want:
            check("size", "pass", f"{want[0]}x{want[1]}")
        elif "deliverSize" in a:
            check("size", "fail", f"{im.width}x{im.height}; deliver exactly {want[0]}x{want[1]}")
        else:
            sw, sh = im.size
            aspect_err = (sw / sh) / (bw / bh) - 1
            if a["transparent"]:
                if abs(aspect_err) > 0.01:
                    check("size", "fail", f"{sw}x{sh}, aspect {aspect_err:+.1%} off {bw}x{bh}; a transparent asset "
                                          "cannot be cropped to fit, re-export at the exact size")
                else:
                    s = bw / sw
                    transform = {"scale": round(s, 4), "crop": [0, 0, sw, sh]}
            else:
                transform = self.fit_opaque(im, a["box"])
            if transform:
                s = transform["scale"]
                status = "fail" if s > max_upscale else "warn"
                check("size", status, f"{sw}x{sh}, not {bw}x{bh}: conformed by scaling x{s:.3f}"
                      + (f" and cropping to source px {transform['crop']}" if transform["crop"] != [0, 0, sw, sh] else "")
                      + (f"; {1 - 1 / s:.0%} below the target density" if s > 1.001 else "")
                      + ("; re-export at the exact size" if status == "warn" else f"; over the x{max_upscale} limit"))

        result = {"asset": a["id"], "state": state, "name": out_name, "date": dt.date.today().isoformat(),
                  "box": a["box"], "source": source, "checks": checks, "transform": transform}
        if any(c["status"] == "fail" for c in checks):
            result["verdict"] = "rejected"
            return result

        if transform:
            x, y, w, h = transform["crop"]
            im = im.crop((x, y, x + w, y + h)).resize((bw, bh), Image.LANCZOS)

        if "deliverSize" not in a:
            result["alignment"] = self.alignment(im, a["box"])
            n = result["alignment"]["ncc"]
            dx, dy = result["alignment"]["offsetPx"]
            detail = (f"correlation {n:.2f} with the reference crop; best fit is {dx:+d}, {dy:+d} master px, "
                      f"scale x{result['alignment']['scale']:.3f}")
            if a.get("kind") == "backdrop" or a["band"] in ("exterior", "far", "back"):
                detail += " (partly hidden in the reference, so a lower score is expected)"
            far = max(abs(dx) / bw, abs(dy) / bh) > 0.02 or abs(result["alignment"]["scale"] - 1) > 0.02
            check("alignment", "warn" if far or n < 0.3 else "pass", detail)

        assets_dir = self.dir / "assets"
        intake_dir = self.dir / "intake"
        assets_dir.mkdir(exist_ok=True)
        intake_dir.mkdir(exist_ok=True)
        out = assets_dir / f"{out_name}.png"
        im.save(out, optimize=True)
        result["output"] = {"file": f"assets/{out.name}", "size": list(im.size),
                            "sha256": hashlib.sha256(out.read_bytes()).hexdigest()}
        result["verdict"] = "accepted_with_warnings" if any(c["status"] == "warn" for c in checks) else "accepted"
        (intake_dir / f"{out_name}.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8",
                                                     newline="\n")
        if "deliverSize" not in a:
            self.review_sheet(im, a, out_name, result).save(intake_dir / f"{out_name}.jpg", quality=88)
        return result

    # ---- alignment ----------------------------------------------------------------------------------

    @staticmethod
    def luma(im: Image.Image, w: int, h: int) -> tuple[np.ndarray, np.ndarray | None]:
        small = im.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1))
        arr = np.asarray(small.convert("RGBA"), dtype=np.float32) / 255
        lum = arr[..., :3] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
        return lum, (arr[..., 3] if "A" in im.getbands() else None)

    @staticmethod
    def ncc(a: np.ndarray, b: np.ndarray, wts: np.ndarray | None = None) -> float:
        if wts is None:
            wts = np.ones_like(a)
        sw = wts.sum()
        if sw < 1:
            return -1.0
        a = a - (a * wts).sum() / sw
        b = b - (b * wts).sum() / sw
        den = np.sqrt((wts * a * a).sum() * (wts * b * b).sum())
        return float((wts * a * b).sum() / den) if den > 0 else -1.0

    def fit_opaque(self, im: Image.Image, box) -> dict:
        """Scale an opaque image to cover the box and choose the crop whose content best matches the reference.
        Among near-equal matches the smallest scale wins (least upscaling)."""
        bx, by, bw, bh = box
        sw, sh = im.size
        cover = max(bw / sw, bh / sh)
        lw = LOW
        lh = round(LOW * bh / bw)
        ref, _ = self.luma(self.ref_crop(box)[0], lw, lh)
        cands = []
        for m in np.arange(1.0, 1.2001, 0.02):
            f = cover * m * lw / bw  # low-res px per source px
            W, H = round(sw * f), round(sh * f)
            src, _ = self.luma(im, W, H)
            for oy in range(0, H - lh + 1):
                for ox in range(0, W - lw + 1):
                    cands.append((self.ncc(src[oy:oy + lh, ox:ox + lw], ref), float(m), ox / f, oy / f))
        best = max(c[0] for c in cands)
        n, m, ox, oy = min((c for c in cands if c[0] >= best - 0.01), key=lambda c: (c[1], -c[0]))
        s = cover * m
        cw, ch = bw / s, bh / s
        ox = min(max(ox, 0), sw - cw)
        oy = min(max(oy, 0), sh - ch)
        return {"scale": round(s, 4), "crop": [round(ox), round(oy), round(cw), round(ch)],
                "method": f"cover x{m:.2f}, crop by reference match (correlation {n:.2f})"}

    def alignment(self, im: Image.Image, box) -> dict:
        """Slide the asset (at scales 0.96-1.04) over the reference around its box; report the best fit."""
        bx, by, bw, bh = box
        margin = 0.06
        ref_img, _ = self.ref_crop(box, margin)
        f = LOW / bw
        RW, RH = round(ref_img.width * f), round(ref_img.height * f)
        ref, _ = self.luma(ref_img, RW, RH)
        mx, my = bw * margin * f, bh * margin * f
        best = (-2.0, 1.0, 0.0, 0.0)
        for s in (0.96, 0.98, 1.0, 1.02, 1.04):
            aw, ah = max(2, round(bw * f * s)), max(2, round(bh * f * s))
            lum, alpha = self.luma(im, aw, ah)
            # centre of the box in low-res reference px
            cx, cy = mx + bw * f / 2, my + bh * f / 2
            for oy in range(0, RH - ah + 1):
                for ox in range(0, RW - aw + 1):
                    n = self.ncc(lum, ref[oy:oy + ah, ox:ox + aw], alpha)
                    if n > best[0]:
                        best = (n, s, (ox + aw / 2 - cx) / f, (oy + ah / 2 - cy) / f)
        n, s, dx, dy = best
        return {"ncc": round(n, 3), "scale": s, "offsetPx": [round(dx), round(dy)],
                "note": "offsetPx moves the asset onto the reference; resolution about "
                        f"{round(1 / f)} master px"}

    # ---- review and assembly -----------------------------------------------------------------------

    def review_sheet(self, im: Image.Image, a: dict, name: str, result: dict) -> Image.Image:
        ref, _ = self.ref_crop(a["box"])
        H = 420
        W = round(H * im.width / im.height)
        if W > 760:
            W, H = 760, round(760 * im.height / im.width)
        def flat(x: Image.Image) -> Image.Image:
            x = x.convert("RGBA")
            bg = Image.new("RGBA", x.size, (40, 40, 44, 255))
            for yy in range(0, x.height, 32):
                for xx in range(0, x.width, 32):
                    if (xx // 32 + yy // 32) % 2:
                        bg.paste((60, 60, 66, 255), (xx, yy, xx + 32, yy + 32))
            return Image.alpha_composite(bg, x).convert("RGB")
        r = ref.resize((W, H), Image.LANCZOS)
        d = flat(im).resize((W, H), Image.LANCZOS)
        o = Image.blend(r, d, 0.5)
        if a["transparent"]:
            o = Image.composite(o, r, im.getchannel("A").resize((W, H)))
        sheet = Image.new("RGB", (W * 3 + 40, H + 120), (18, 18, 22))
        g = ImageDraw.Draw(sheet)
        for i, (img, label) in enumerate(((r, "reference crop"), (d, "delivered (conformed)"), (o, "50% overlay"))):
            sheet.paste(img, (10 + i * (W + 10), 34))
            g.text((10 + i * (W + 10), 10), label, fill=(230, 230, 230), font=font(18))
        lines = [f"{name}  box {a['box']}  verdict: {result.get('verdict', '?')}"]
        lines += [f"{c['status'].upper():4}  {c['check']}: {c['detail']}" for c in result["checks"]
                  if c["status"] != "pass" or c["check"] == "alignment"]
        for i, t in enumerate(lines[:4]):
            g.text((10, H + 44 + i * 18), t[:230], fill=(230, 230, 230), font=font(14))
        return sheet

    def assemble(self) -> list[str]:
        """Composite accepted assets in band order over a dimmed reference."""
        W, H = self.scene["canvas"]["width"], self.scene["canvas"]["height"]
        order = {b["id"]: b["order"] for b in self.scene["bands"]}
        ref = self.reference.resize((W, H), Image.LANCZOS)
        base = Image.blend(ref.convert("L").convert("RGB"), Image.new("RGB", (W, H), (0, 0, 0)), 0.6)
        canvas = base.convert("RGBA")
        placed = []
        rml = (self.dir / "rive" / "scene.rml").read_text(encoding="utf-8")
        missing = []
        reports = sorted((self.dir / "intake").glob("*.json"))
        items = []
        for p in reports:
            r = json.loads(p.read_text(encoding="utf-8"))
            a = self.assets[r["asset"]]
            if "deliverSize" in a:
                continue
            if a.get("states") and r["state"] != a["states"][0]:
                continue  # the first state is the reference lighting
            items.append((order[a["band"]], a, r))
        for _, a, r in sorted(items, key=lambda t: t[0]):
            img = Image.open(self.dir / r["output"]["file"]).convert("RGBA")
            canvas.alpha_composite(img, (a["box"][0], a["box"][1]))
            placed.append(r["name"])
        for p in reports:
            r = json.loads(p.read_text(encoding="utf-8"))
            if f"../{r['output']['file']}" not in rml:
                missing.append(r["name"])
        out = canvas.convert("RGB").resize((W // 2, H // 2), Image.LANCZOS)
        g = ImageDraw.Draw(out)
        g.text((12, H // 2 - 30), f"assembly: {len(placed)} of {len(self.scene['assets'])} assets in place "
               "(colour); greyed areas are the reference", fill=(255, 255, 255), font=font(20), stroke_width=2,
               stroke_fill=(0, 0, 0))
        out.save(self.dir / "reference" / "assembly.jpg", quality=86)
        return missing


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("scene_dir", type=Path)
    ap.add_argument("files", nargs="*", type=Path)
    ap.add_argument("--as", dest="as_name", help="asset name when the file name is not <id>[__<state>]")
    ap.add_argument("--max-upscale", type=float, default=1.25)
    ap.add_argument("--assemble", action="store_true")
    args = ap.parse_args()
    t = Intake(args.scene_dir)
    if args.as_name and len(args.files) != 1:
        ap.error("--as takes exactly one file")
    status = 0
    for f in args.files:
        name = args.as_name or f.stem.lower()
        try:
            r = t.intake(f, name, args.max_upscale)
        except ValueError as e:
            print(f"rejected {f.name}: {e}")
            status = 1
            continue
        print(f"{r['verdict']}: {f.name} -> {r['name']}")
        for c in r["checks"]:
            if c["status"] != "pass" or c["check"] == "alignment":
                print(f"  {c['status']:4} {c['check']}: {c['detail']}")
        if r["verdict"] == "rejected":
            status = 1
    if args.assemble or args.files:
        missing = t.assemble()
        print("assembly: reference/assembly.jpg")
        for m in missing:
            print(f"  not yet in rive/scene.rml: {m}")
    return status


if __name__ == "__main__":
    sys.exit(main())
