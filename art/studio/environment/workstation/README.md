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
