# Asset pipeline spike

This spike tests a separated raster part (`sleeve.png`) with a scripted, skinned mesh. It also includes an SVG part (`hand.svg`) converted with `rive svg`. Results are in [ASSET_PIPELINE.md](../../ASSET_PIPELINE.md).

The test art is deliberately crude: these are not style references.

```sh
# re-compute the mesh (patches only <Mesh id="0:21"> in scene.rml)
python ../../../../scripts/studio/rive_mesh.py --image sleeve.png --rml scene.rml \
  --mesh-id 0:21 --image-pos 300,200 --chain 40,60:240,60:420,60 --tendons 0:40,0:41 --audit

rive . --verify
rive . --artboard=Unmeshed --screenshot=build/unmeshed.png --advance=0
rive . --artboard=Meshed --screenshot=rest.png --advance=0 --compare=build/unmeshed.png  # ≈0.04 % differ
rive . --artboard=Meshed --screenshot=bent.png --advance=1s                             # about 70° bend

# regenerate hand.rml from the SVG (overwrites)
rive svg hand.svg --out=hand.rml --artboard=Hand --force
```
