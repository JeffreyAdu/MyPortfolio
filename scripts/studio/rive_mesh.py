#!/usr/bin/env python3
"""
Compute a skinned Rive mesh for a limb-like raster part and patch it into ONE
existing <Mesh> element of an .rml file, leaving the rest of the file as it is.

This follows the Rive CLI guidance (rive docs rigging -> "Mesh craft", and
rive docs workflow -> "Patch, do not regenerate"): a script may compute the
vertices, triangles and weights nobody edits by hand, but it must not write
the markup around them.

Scope (spike quality): straight limb parts on a 2-bone chain, the common case
for sleeves, forearms, legs and trouser legs. Faces, hair and cloth still need
Editor work (see docs/studio/ASSET_PIPELINE.md).

Usage:
  python scripts/studio/rive_mesh.py \
      --image sleeve.png --rml scene.rml --mesh-id 0:21 \
      --image-pos 300,200 --chain 40,60:240,60:420,60 \
      --tendons 0:40,0:41 [--blend 0.8] [--margin 3] [--audit]

  --chain   joint positions in image pixels: root start, joint, chain end
  --tendons ids of the bones for the first and second chain segment
"""
from __future__ import annotations

import argparse
import base64
import math
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ALPHA_EDGE = 26  # 10% alpha, Rive's outline threshold


def leb128(n: int) -> bytes:
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)


def parse_pt(s: str) -> tuple[float, float]:
    x, y = s.split(",")
    return float(x), float(y)


class Limb:
    def __init__(self, img: Image.Image, chain: list[tuple[float, float]], margin: float):
        self.a = img.getchannel("A")
        self.W, self.H = img.size
        self.chain = chain
        self.margin = margin
        (x0, y0), (x2, y2) = chain[0], chain[-1]
        L = math.hypot(x2 - x0, y2 - y0)
        self.dir = ((x2 - x0) / L, (y2 - y0) / L)
        self.nrm = (-self.dir[1], self.dir[0])
        self.origin = chain[0]
        self.length = L
        self.joint_s = math.hypot(chain[1][0] - x0, chain[1][1] - y0)

    def opaque(self, x: float, y: float) -> bool:
        xi, yi = int(round(x)), int(round(y))
        if not (0 <= xi < self.W and 0 <= yi < self.H):
            return False
        return self.a.getpixel((xi, yi)) >= ALPHA_EDGE

    def at(self, s: float, t: float = 0.0) -> tuple[float, float]:
        return (
            self.origin[0] + self.dir[0] * s + self.nrm[0] * t,
            self.origin[1] + self.dir[1] * s + self.nrm[1] * t,
        )

    def edge(self, s: float, sign: int) -> float:
        """Distance from the bone line to the art's edge on one side, plus margin."""
        t = 0.0
        while self.opaque(*self.at(s, sign * (t + 1))) and t < max(self.W, self.H):
            t += 1
        return t + self.margin

    def tip(self, sign: int) -> float:
        """Arc-length of the art's end along the bone line (sign -1 start, +1 end)."""
        s = 0.0 if sign < 0 else self.length
        # walk inward until opaque, then outward until clear
        step = 1 if sign < 0 else -1
        while not self.opaque(*self.at(s)) and 0 <= s <= self.length:
            s += step
        while self.opaque(*self.at(s - step)):
            s -= step
        return s - step + (-self.margin if sign < 0 else self.margin)


def build(limb: Limb, blend_widths: float):
    s_start, s_end = limb.tip(-1), limb.tip(+1)
    width_at = lambda s: limb.edge(s, -1) + limb.edge(s, +1)
    wj = width_at(limb.joint_s)
    # stations: rows at each end, joint row +-0.3 limb widths, 1 row per straight section
    j = limb.joint_s
    raw = [
        s_start + 0.35 * width_at(s_start + wj * 0.5),
        (s_start + j) / 2,
        j - 0.3 * wj,
        j,
        j + 0.3 * wj,
        (j + s_end) / 2,
        s_end - 0.35 * width_at(s_end - wj * 0.5),
    ]
    stations = sorted(set(round(s, 2) for s in raw if s_start < s < s_end))

    L, C, R = [], [], []
    for s in stations:
        L.append(limb.at(s, -limb.edge(s, -1)))
        C.append(limb.at(s))
        R.append(limb.at(s, +limb.edge(s, +1)))
    T0, T1 = limb.at(s_start), limb.at(s_end)
    # rounded ends: one extra outline point per side between the tip and the end row
    cs0 = s_start + 0.12 * wj
    cs1 = s_end - 0.12 * wj
    CL0, CR0 = limb.at(cs0, -limb.edge(cs0, -1)), limb.at(cs0, +limb.edge(cs0, +1))
    CL1, CR1 = limb.at(cs1, -limb.edge(cs1, -1)), limb.at(cs1, +limb.edge(cs1, +1))

    # contour first (editor reads the leading ContourMeshVertex run as the outline)
    contour = [T0, CL0] + L + [CL1, T1, CR1] + list(reversed(R)) + [CR0]
    interior = C
    verts = contour + interior
    n = len(stations)
    iT0, iCL0 = 0, 1
    iL = lambda i: 2 + i
    iCL1, iT1, iCR1 = 2 + n, 3 + n, 4 + n
    iR = lambda i: 5 + n + (n - 1 - i)
    iCR0 = 5 + 2 * n
    iC = lambda i: len(contour) + i

    tris = [(iT0, iCL0, iC(0)), (iCL0, iL(0), iC(0)), (iT0, iC(0), iCR0), (iCR0, iC(0), iR(0))]
    for i in range(n - 1):
        if i % 2 == 0:  # alternate diagonals so the part bends the same both ways
            tris += [(iL(i), iL(i + 1), iC(i + 1)), (iL(i), iC(i + 1), iC(i))]
            tris += [(iR(i), iC(i), iC(i + 1)), (iR(i), iC(i + 1), iR(i + 1))]
        else:
            tris += [(iL(i), iL(i + 1), iC(i)), (iL(i + 1), iC(i + 1), iC(i))]
            tris += [(iR(i), iC(i), iR(i + 1)), (iC(i), iC(i + 1), iR(i + 1))]
    k = n - 1
    tris += [(iL(k), iCL1, iC(k)), (iCL1, iT1, iC(k)), (iT1, iCR1, iC(k)), (iCR1, iR(k), iC(k))]

    # weights: parent first, blend centred on the joint, smoothstep over blend width
    bw = blend_widths * wj

    def proj(p):
        return (p[0] - limb.origin[0]) * limb.dir[0] + (p[1] - limb.origin[1]) * limb.dir[1]

    weights = []
    for p in verts:
        t = (proj(p) - (j - bw / 2)) / bw
        t = min(1.0, max(0.0, t))
        t = t * t * (3 - 2 * t)
        child = round(255 * t)
        if child < 3:
            child = 0
        if child > 252:
            child = 255
        weights.append((255 - child, child))
    return verts, len(contour), tris, weights, wj


def weight_attrs(w):
    parent, child = w
    if child == 0:
        return 'values="255" indices="1"'
    if parent == 0:
        return 'values="255" indices="2"'
    return f'values="{parent | (child << 8)}" indices="{1 | (2 << 8)}"'


def mesh_xml(img_size, verts, n_contour, tris, weights, image_pos, chain, tendon_ids, indent):
    W, H = img_size
    ix, iy = image_pos
    lines = []
    for k, ((x, y), w) in enumerate(zip(verts, weights)):
        kind = "ContourMeshVertex" if k < n_contour else "MeshVertex"
        lx, ly = x - W / 2, y - H / 2
        lines.append(
            f'{indent}<{kind} x="{lx:.2f}" y="{ly:.2f}" u="{x / W:.5f}" v="{y / H:.5f}" name="V{k}">'
            f"<Weight {weight_attrs(w)}/></{kind}>"
        )
    lines.append(f'{indent}<Skin tx="{ix}" ty="{iy}" name="Skin">')
    for k, tid in enumerate(tendon_ids):
        bx, by = chain[k]
        wx, wy = ix + bx - W / 2, iy + by - H / 2
        lines.append(f'{indent}    <Tendon boneId="{tid}" tx="{wx:.2f}" ty="{wy:.2f}" name="T{k}"/>')
    lines.append(f"{indent}</Skin>")
    idx = base64.b64encode(b"".join(leb128(i) for t in tris for i in t)).decode()
    return "\n".join(lines), idx


def patch(rml: Path, mesh_id: str, inner: str, idx: str):
    src = rml.read_text(encoding="utf-8")
    pat = re.compile(
        r'(?P<open><Mesh\b(?P<attrs>[^>]*\bid="' + re.escape(mesh_id) + r'"[^>]*?)(?<!/)>)(?P<body>.*?)(?P<close>\s*</Mesh>)',
        re.S,
    )
    m = pat.search(src)
    if not m:
        sys.exit(f"no <Mesh id=\"{mesh_id}\"> with a closing tag in {rml}")
    attrs = re.sub(r'\s*triangleIndexBytes="[^"]*"', "", m.group("attrs"))
    opener = f'<Mesh triangleIndexBytes="{idx}"{attrs}>'
    new = src[: m.start()] + opener + "\n" + inner + m.group("close") + src[m.end():]
    rml.write_text(new, encoding="utf-8")


def audit(img, verts, n_contour, tris, wj, char_height):
    W, H = img.size
    a = img.getchannel("A")
    poly = Image.new("L", (W, H), 0)
    ImageDraw.Draw(poly).polygon([tuple(v) for v in verts[:n_contour]], fill=255)
    pm, am = poly.tobytes(), a.tobytes()
    inside = sum(1 for p in pm if p)
    opaque_outside = sum(1 for m, al in zip(pm, am) if not m and al >= ALPHA_EDGE)
    transparent_inside = sum(1 for m, al in zip(pm, am) if m and al < ALPHA_EDGE)

    def min_angle(t):
        P = [verts[i] for i in t]
        angs = []
        for k in range(3):
            a0, b0, c0 = P[k], P[(k + 1) % 3], P[(k + 2) % 3]
            v1 = (b0[0] - a0[0], b0[1] - a0[1])
            v2 = (c0[0] - a0[0], c0[1] - a0[1])
            d = math.hypot(*v1) * math.hypot(*v2)
            angs.append(math.degrees(math.acos(max(-1, min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / d)))) if d else 0)
        return min(angs)

    angles = sorted(min_angle(t) for t in tris)
    s = math.sqrt(inside) / char_height
    budget = round(30 * (s / 0.25) ** 0.38) + 3 * 3
    return {
        "vertices": len(verts),
        "triangles": len(tris),
        "budget (formula + 3 per joint row)": budget,
        "opaque px outside mesh": opaque_outside,
        "transparent share of mesh": round(transparent_inside / max(inside, 1), 3),
        "median min angle (deg)": round(angles[len(angles) // 2], 1),
        "share of triangles < 20 deg": round(sum(1 for x in angles if x < 20) / len(angles), 3),
        "joint width (px)": round(wj, 1),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--image", required=True)
    ap.add_argument("--rml", required=True)
    ap.add_argument("--mesh-id", required=True)
    ap.add_argument("--image-pos", required=True, help="Image x,y in artboard space (unrotated)")
    ap.add_argument("--chain", required=True, help="x,y:x,y:x,y joint positions in image px")
    ap.add_argument("--tendons", required=True, help="bone ids for segment 1 and 2")
    ap.add_argument("--blend", type=float, default=0.8, help="blend width in limb widths")
    ap.add_argument("--margin", type=float, default=3)
    ap.add_argument("--char-height", type=float, default=1400, help="character height in the same px units")
    ap.add_argument("--audit", action="store_true")
    ap.add_argument("--indent", default="                ")
    a = ap.parse_args()

    img = Image.open(a.image).convert("RGBA")
    chain = [parse_pt(p) for p in a.chain.split(":")]
    limb = Limb(img, chain, a.margin)
    verts, n_contour, tris, weights, wj = build(limb, a.blend)
    inner, idx = mesh_xml(img.size, verts, n_contour, tris, weights, parse_pt(a.image_pos), chain, a.tendons.split(","), a.indent)
    patch(Path(a.rml), a.mesh_id, inner, idx)
    print(f"patched Mesh {a.mesh_id}: {len(verts)} vertices, {len(tris)} triangles")
    if a.audit:
        for k, v in audit(img, verts, n_contour, tris, wj, a.char_height).items():
            print(f"  {k}: {v}")


if __name__ == "__main__":
    main()
