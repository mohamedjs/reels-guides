---
name: room-to-3d-reel
description: >-
  Turn photos of a real room into a vertical 9:16 3D animated explainer reel in Blender
  using Python, Poly Haven CC0 PBR materials, simple low-poly characters, smooth
  Catmull-Rom camera paths, Gemini TTS multi-speaker voice-over in Google AI Studio,
  faster-whisper line timing, and FFmpeg (-16 LUFS, voice only, no music). Use when the
  user asks to "turn my room into a 3D video", "build my room in Blender", "make a 3D
  explainer reel", "Blender explainer reel", "animate characters in my room", or wants
  the full behind-the-scenes 3D reel pipeline.
---

# Room-to-3D Explainer Reel

Build a vertical `1080x1920` (9:16) 3D animated reel set in a stylized Blender recreation of the user's real room, driven by a short two-speaker script and synced frame-for-frame to a free Gemini TTS voice take.

## Prerequisites Check

Before starting, verify the local tools are available on `PATH`:

```bash
blender --version
ffmpeg -version
python3 --version
python3 -c "import faster_whisper; print(faster_whisper.__version__)"
```

On Windows PowerShell, use `python` instead of `python3` if needed, and confirm Blender and FFmpeg are on `PATH`.

## Bundled Scripts

All scripts live in `scripts/` next to this `SKILL.md` and accept `--help`:

| Script | Purpose |
|---|---|
| `scripts/download_polyhaven.py` | Fetch free CC0 PBR maps (`Diffuse`, `Rough`/`ARM`, `nor_gl`) from the public Poly Haven API (stdlib only). |
| `scripts/build_room_blockout.py` | Build a parametric Blender room, modular furniture roots, two low-poly desk characters, night lighting, and optional Poly Haven PBR desk wood. |
| `scripts/render_camera_path.py` | Animate a camera on a smooth Catmull-Rom spline (or beat-synced cuts from `lines.json`) and render numbered `1080x1920` PNG frames with Cycles (GPU/CPU) or Eevee. |
| `scripts/voice_timing.py` | Run `faster-whisper` on a voice WAV take + `voice.json` to produce silence-snapped `lines.json`. |
| `scripts/make_video.sh` | Join numbered PNG frames + voice WAV into a `-16 LUFS` H.264 MP4 (Linux / macOS / WSL). |
| `scripts/make_video.ps1` | Windows PowerShell equivalent of `make_video.sh`. |

---

## Workflow (Voice-First, 3D-Second)

Always lock the script and voice timing before committing to a full frame render. Never stretch or freeze 3D footage to fit audio.

### 1. Gather Room Reference & Measurements

1. Ask the user for 2-4 wide photos of their room (corners, desk wall, window/door wall) and rough dimensions (width x depth x height in meters; default starter size is `3.4 x 3.9 x 2.88 m`).
2. List the main furniture anchors (desk, monitor, chair, shelves, window, accent lights) and color palette.
3. Keep the real room photos strictly as private reference while coding the 3D scene. Do **not** embed raw user photos, personal names, emails, or readable screen text inside the final public video unless the user explicitly asks to include them.

### 2. Write the Dialogue Script (`voice.json`)

1. Write a tight 12-20 line conversation (~60-90 seconds total) between two desk characters (`CharA` and `CharB`, or the user's chosen character names).
2. Keep the hook under 2 seconds. Every line should match one clear visual beat or camera angle.
3. For Arabic or other non-English scripts, write English tool names phonetically in the target alphabet so TTS pronounces them cleanly.
4. Save `voice.json` in the project working directory:

```json
[
  {"id": "hook", "speaker": "CharA", "text": "How was this whole video made?"},
  {"id": "room", "speaker": "CharB", "text": "Everything in this room was built in Blender with Python code."}
]
```

### 3. Record One Multi-Speaker Take (Gemini TTS)

1. Have the user open [Google AI Studio — Generate Speech](https://aistudio.google.com/generate-speech) (free, no API key required).
2. Choose **Multi-speaker audio** and **Gemini Flash TTS**.
3. Pick two distinct voices (for example, **Charon** for Speaker 1 and **Kore** for Speaker 2).
4. Set a calm style prompt matching the room's late-night mood (for example: *"Two friends talking calmly in a quiet room at night, clear and natural pace, short pause before each reply. Read the exact text word for word."*).
5. Paste each line into its speaker block (without speaker name prefixes), click **Run**, and click **Download** to save `vo.wav` in the project folder.
6. Optional pacing cleanup: if long pauses slow the take down, trim silences above `0.28 s` or apply a gentle `atempo=1.06..1.12` via FFmpeg before running step 4.
7. **Voice only — never add background music.**

### 4. Extract Exact Line Timings (`lines.json`)

Run `voice_timing.py` to align every line in `voice.json` against `vo.wav` and snap edges to RMS silence gaps:

```bash
python3 scripts/voice_timing.py \
  --script ./voice.json \
  --audio ./vo.wav \
  --lang en \
  --out ./lines.json
```

Use `--lang ar` for Arabic (automatically selects `large-v3-turbo`). Inspect the printed table and fix any edge warnings before rendering.

### 5. Download CC0 Materials from Poly Haven

Fetch 2K PBR maps (Diffuse, Roughness/ARM, OpenGL Normal) for surfaces like wood desks, plaster walls, or fabric:

```bash
python3 scripts/download_polyhaven.py weathered_brown_planks --res 2k --out ./textures/wood
```

Keep textures in a local `./textures/` folder inside the project and wire Roughness and Normal maps with `Non-Color` colorspace in Blender.

### 6. Build the 3D Room, Characters & Night Lighting

1. Start from the parametric starter blockout and test it headless:

```bash
blender -b --factory-startup --python-exit-code 1 \
  -P scripts/build_room_blockout.py -- \
  --width 3.4 --depth 3.9 --height 2.88 \
  --wood-dir ./textures/wood \
  --out ./room.blend \
  --render-preview ./preview.png \
  --engine cycles --samples 24 --pct 50
```

2. Inspect `./preview.png` visually. Then customize a project-local copy of `build_room_blockout.py` to match the user's room photos:
   - Keep logical furniture groups parented under named Empty roots (`DeskSetup_Root`, `RoomFurniture_Root`, `Characters_Root`) so objects can be moved or hidden cleanly.
   - Keep characters low-poly and expressive (basic icospheres/beveled boxes + dark rounded-rectangle eyes; no complex rigging needed).
   - Use night-time lighting: low dark-blue world (`Strength = 0.02`), `AgX` (`AgX - Punchy`), emissive monitor/LED accents, and warm key + cool rim area lights.
   - If the user has no dedicated GPU, pass `--engine eevee` for fast preview and final renders.

### 7. Animate Camera Path & Render PNG Frames

1. **Always render 2-3 test frames first** and inspect them visually for dark exposure, wall clipping, occluded characters, or broken textures:

```bash
blender -b --factory-startup --python-exit-code 1 \
  -P scripts/render_camera_path.py -- \
  --blend ./room.blend \
  --lines ./lines.json \
  --out ./frames \
  --start 1 --end 3 \
  --engine cycles --samples 20 --pct 50
```

2. Once test frames look right, render the full numbered PNG sequence (always PNG frames first, never straight to MP4, so interrupted renders can resume with `--start <frame>`):

```bash
blender -b --factory-startup --python-exit-code 1 \
  -P scripts/render_camera_path.py -- \
  --blend ./room.blend \
  --lines ./lines.json \
  --out ./frames \
  --engine cycles --samples 24 --pct 100
```

Add `--show-path` on a behind-the-scenes beat to visualize the glowing 3D Catmull-Rom curve and control points.

### 8. Join Frames + Voice with FFmpeg

Linux / macOS / WSL:

```bash
bash scripts/make_video.sh \
  --frames ./frames \
  --audio ./vo.wav \
  --fps 24 \
  --out ./episode.mp4
```

Windows PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\make_video.ps1 `
  -Frames .\frames `
  -Audio .\vo.wav `
  -Fps 24 `
  -Out .\episode.mp4
```

### 9. Final Quality Check

Before handing the video to the user, verify:
- Resolution is `1080x1920`, `24 fps` (matching the Blender render), `yuv420p` H.264.
- Integrated loudness is `-16 LUFS` (±1 LU) and true peak is `<= -1.5 dBTP`.
- Voice is clean and synced (no music, no missing lines, no clipped ending).
- No wall clipping, floating furniture, black frames, or leaked private room/screen data.
- For Arabic captions or overlays, render 2D PNG cards with system Python (`Pillow` + `arabic-reshaper` + `python-bidi`) using separate fonts for Arabic and Latin/digits — never rely on Blender's bundled Python for Pillow or mixed-script Arabic fonts.

## Rules

- Use relative project paths and CLI flags in every script; never hardcode user home directories or machine-specific mount paths.
- Render numbered PNGs to disk before encoding MP4.
- Voice only; never add background music.
- Never include private personal photos, emails, tokens, or account names in generated scenes or outputs.
- Verify 2-3 test frames visually before running a full animation render.
