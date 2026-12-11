# Rive capability spike (throwaway)

This spike checks whether RML and the Rive CLI can express the rig and control logic the studio needs. The art is deliberately crude: do not use it as a style reference.

Built and checked with `rive 1.14.1`, not signed in. Because it was not signed in, no `.riv` file was written.

```sh
rive . --verify
rive inspect . --summary
rive . --screenshot=out.png --data=viseme=1 --advance=0.3s
rive . --screenshot=out.png --advance=0.1s --data=wave=1 --advance=0.4s
rive . --data-dump=- --data=mood=thinking --advance=0.1s
```

The view model is `Character`. Its properties:

| Property | Type | What it drives |
|---|---|---|
| `viseme` | number, 0–3 | Mouth pose |
| `lookX`, `lookY` | number, −1..1 | Eye-look joystick |
| `energy` | number, 0–100 | 1D blend |
| `wave` | trigger | IK gesture |
| `isSpeaking` | boolean | Not wired yet |
| `mood` | enum: neutral / happy / thinking | Not wired yet |

Results are written up in [TECHNICAL_RESEARCH.md §2.4](../../TECHNICAL_RESEARCH.md).
