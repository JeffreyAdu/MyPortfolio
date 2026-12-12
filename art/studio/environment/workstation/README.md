# Workstation scene: production kit

**The approved reference:** [`reference/workstation-concept.png`](reference/workstation-concept.png). Jeffrey and ChatGPT approved it on 2026-12-12, and it is authoritative for composition, lighting, materials and proportions.

**The rest of the kit:**

| File | What it is |
|---|---|
| [`scene.json`](scene.json) | The specification:<br>- canvas and coordinates;<br>- perspective;<br>- lighting;<br>- depth bands;<br>- spots, paths and anchors;<br>- hotspots;<br>- camera shots;<br>- every asset's box. |
| [`ASSET_INVENTORY.md`](ASSET_INVENTORY.md) | The asset list to produce, generated from `scene.json`. |
| [`reference/asset-map.jpg`](reference/asset-map.jpg) | Every asset box over the reference. |
| [`reference/crops/`](reference/crops/) | The reference cut to each asset box: what each asset must match. |
| [`reference/guides.jpg`](reference/guides.jpg) | Horizon, vanishing points, walk paths, spots (with Jeffrey's height), anchors and hotspots. |
| [`reference/shots.jpg`](reference/shots.jpg) | Camera shots: solid lines are landscape, dashed are portrait. |
| [`rive/`](rive/) | The Rive production file (RML): the `Env` artboard, camera, bands, anchors and view model, with the reference as an alignment layer. |

## Producing an asset

1. Pick an id from `ASSET_INVENTORY.md`. Open its crop and find it on `asset-map.jpg`.
2. Produce it at **exactly the listed size** in master pixels (3840×2160 canvas).
   - Background transparent, unless the asset is marked opaque.
   - sRGB, 8-bit.
   - PNG (WebP is also fine). SVG only where the format says `svg`.
3. **Match the reference:**
   - the same object, proportions and materials;
   - the same light, with a natural key from the upper left and warm practicals;
   - the same perspective (`guides.jpg`).

   Placed at the listed x, y, the asset must sit exactly over the reference.
4. **Paint it complete.** Include the parts other assets cover (for example, the floor under the desk or the shelf behind the lamp), with a few pixels of overlap at the edges.
5. Name the file `<id>.png`, or `<id>__<state>.png` for each listed state. Put it in `assets/` next to this file.

The reference is 1672×941. The master canvas is 2.3× larger, so produce assets at full detail rather than by enlarging the crops.

## Intake

Each delivered file is checked and integrated on its own; assembly does not wait for the full set.

```
python scripts/studio/asset_intake.py art/studio/environment/workstation <delivered-file>...
```

- **Checks:**
  - the name maps to an asset and state in `scene.json`;
  - PNG or WebP, 8-bit, sRGB (other profiles are converted);
  - transparency as specified;
  - exact size.
- **Alignment:** the asset is compared with its reference crop, and the best-fit offset and scale are reported. This measures placement, not artistic quality: assets that are partly hidden in the reference score lower by nature.
- **Near-misses are conformed with a warning:**
  - An opaque asset of the wrong size is scaled to cover its box and cropped where it best matches the reference.
  - A transparent asset is resized only if its aspect ratio matches.

  Re-exporting at the exact size is still the fix.
- **Output:**
  - `assets/<name>.png`;
  - `intake/<name>.json`: the checks, measurements, transform and hashes;
  - `intake/<name>.jpg`: reference crop, asset and a 50% overlay, for human review;
  - `reference/assembly.jpg`: every accepted asset in band order over the greyed reference.
- **Rive:** add each accepted asset to its band in `rive/scene.rml`, at x, y = box / 2 and scale 0.5. The tool lists any accepted asset that is still missing there.

Monitor content (`content_monitor_*`) is delivered flat at `deliverSize` (1920×1080), so it gets no alignment check.

## Provisional

These values are starting points and will be tuned on the first real assets:
- the 3840×2160 density;
- texture memory;
- parallax factors;
- the camera height (±12% on character scale).

## Regenerating

After editing `scene.json`:

```
python scripts/studio/scene_spec.py art/studio/environment/workstation
```

This validates the spec and redraws the guides, the asset map, the crops and the inventory.
