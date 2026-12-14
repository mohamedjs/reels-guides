# Tech Room EP05: How This 3D Reel Was Made (Room to 3D Video)

> No camera, no microphone, no paid AI video generator. Just Blender, Python, free CC0 textures, Gemini TTS, and FFmpeg — and a reusable AI agent skill you can run on your own room.

## What You Get in This Folder

- **This guide (`README.md`):** Every tool, per-OS install instructions (**Windows, macOS, and Linux**), the exact step-by-step workflow used to make EP05, the cross-platform FFmpeg command, and troubleshooting.
- **A ready-to-use AI agent skill ([`room-to-3d-reel/`](room-to-3d-reel/)):** Drop it into Claude Code, Gemini CLI, Antigravity CLI (`agy`), or OpenAI Codex CLI and ask your agent to turn photos of *your* room into a vertical 3D reel. It includes [`SKILL.md`](room-to-3d-reel/SKILL.md) plus 6 generic, working starter scripts in [`room-to-3d-reel/scripts/`](room-to-3d-reel/scripts/).

---

## 1. Free Tools Used

Everything in this pipeline is free and runs locally (except Gemini TTS, which runs free in Google AI Studio in your browser):

| Tool | What It Does | Link |
|---|---|---|
| **Blender** (4.2+ / 5.2 LTS) | Builds the 3D room, furniture, characters, lighting, and camera animation; renders numbered PNG frames | [blender.org](https://www.blender.org/download/) |
| **Poly Haven** (CC0) | Free public-domain PBR textures (Diffuse, Roughness/ARM, OpenGL Normal) via website or public API | [polyhaven.com/textures](https://polyhaven.com/textures) |
| **Gemini TTS in Google AI Studio** | Generates the entire multi-speaker dialogue in one clean WAV take (no API key required) | [aistudio.google.com/generate-speech](https://aistudio.google.com/generate-speech) |
| **FFmpeg** | Joins numbered PNG frames + voice WAV into a vertical `1080x1920` MP4 normalized to `-16 LUFS` | [ffmpeg.org](https://ffmpeg.org/download.html) |
| **Python 3 + `faster-whisper`** | Runs locally on your WAV take to find the exact start/end timestamp of every spoken line | [python.org](https://www.python.org/downloads/) · [faster-whisper](https://github.com/SYSTRAN/faster-whisper) |
| **AI Coding Agent** (pick one) | Reads your room photos and iterates on the Blender Python scripts for you | [Claude Code](https://code.claude.com/docs/en/setup) · [Gemini CLI](https://github.com/google-gemini/gemini-cli) · [Antigravity CLI](https://antigravity.google/download) · [Codex CLI](https://github.com/openai/codex) |

---

## 2. Install Prerequisites (Windows, macOS, Linux)

### Windows (PowerShell)

Install all four tools with `winget` (built into Windows 10/11), or download the official installers from the links in Section 1:

```powershell
winget install BlenderFoundation.Blender
winget install Gyan.FFmpeg
winget install Python.Python.3.12
winget install Git.Git
```

> **Windows PATH note (important):**
> 1. **Open a brand-new PowerShell window** after running `winget` so FFmpeg, Python, and Git appear on `PATH`.
> 2. **Blender is often not added to `PATH` automatically.** If `blender --version` says *"not recognized"*, add your Blender install folder (for example `C:\Program Files\Blender Foundation\Blender 5.2` or `Blender 4.5`) to your User `Path` in **System Properties → Environment Variables**, or add it for the current PowerShell session:
>    ```powershell
>    $env:Path += ";C:\Program Files\Blender Foundation\Blender 5.2"
>    ```
> 3. If FFmpeg is installed manually from a zip archive, add its `bin` folder (e.g. `C:\ffmpeg\bin`) to `Path` the same way.

### macOS (Terminal + Homebrew)

Install [Homebrew](https://brew.sh) if you don't have it, then run:

```bash
brew install --cask blender
brew install ffmpeg python git
```

If `blender --version` isn't found in Terminal, link the app binary once:

```bash
sudo ln -sf /Applications/Blender.app/Contents/MacOS/Blender /usr/local/bin/blender
```
*(On Apple Silicon Homebrew setups, `/opt/homebrew/bin/blender` also works.)*

### Linux (Ubuntu / Debian)

```bash
sudo apt update
sudo apt install -y ffmpeg python3 python3-pip python3-venv git
```

For **Blender on Linux**, Ubuntu's `apt` package is often several versions behind. Download the latest Linux LTS `.tar.xz` from [blender.org/download](https://www.blender.org/download/), extract it, and link `blender` into `~/.local/bin`:

```bash
mkdir -p ~/.local/bin
ln -sf /path/to/extracted/blender-5.2.*/blender ~/.local/bin/blender
```
*(Make sure `~/.local/bin` is on your `PATH`, or install via `sudo snap install blender --classic`.)*

### Install `faster-whisper` (All OSes)

Create a virtual environment inside your project folder so system Python stays clean:

```bash
# Linux / macOS
python3 -m venv .venv
source .venv/bin/activate
pip install faster-whisper numpy
```

```powershell
# Windows (PowerShell)
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install faster-whisper numpy
```

### Verify Every Tool

Run these commands in your terminal — each should print a version number without errors:

```bash
blender --version
ffmpeg -version
python3 --version        # or: python --version on Windows
git --version
python3 -c "import faster_whisper; print(faster_whisper.__version__)"
```

---

## 3. Step-by-Step: How EP05 Was Made

EP05 is an 85.75-second vertical reel (`1080x1920`, `24 fps`, `2,058` frames, 20 spoken lines + a 1-second silent end card, voice only at `-16.1 LUFS`, **no background music**). Here is the exact workflow behind it, paired with the starter scripts in [`room-to-3d-reel/scripts/`](room-to-3d-reel/scripts/).

### Step 1: Take Photos of Your Real Room as Reference

- Shoot 2-4 wide photos of your room from the corners so you can see where the walls, window, door, desk, and main furniture sit.
- Note rough room dimensions in meters (for example, the room in EP05 is `3.40 m` wide × `3.90 m` deep × `2.88 m` tall).
- **Privacy tip:** You only need the photos as visual reference while writing the Blender script — you never have to show real room photos in your public video. EP05's final cut is 100% 3D Blender renders with zero real photos.

### Step 2: Build the Room in Blender with Python

Instead of clicking around the Blender UI manually, everything is generated reproducibly with Python (`bpy` + `bmesh`):

1. **Gray clay blockout:** Floor, ceiling, four walls, and window/door openings.
2. **Modular furniture groups:** Parent each logical unit under a named Empty (`DeskSetup_Root`, `RoomFurniture_Root`, `Characters_Root`). Grouping makes it trivial to move, swap, or hide an entire object (for instance, hiding an office chair cleanly across shots without editing geometry).
3. **Free CC0 materials from Poly Haven:** Realistic wood doesn't need hand painting. Download 3 texture maps — **Diffuse (Color)**, **Roughness** (or the green channel of a packed `ARM` map), and **OpenGL Normal (`nor_gl`)** — and wire them into Blender's `Principled BSDF` (set Roughness and Normal image nodes to `Non-Color`). In EP05, the desk wood uses Poly Haven's CC0 `weathered_brown_planks`.
4. **Night lighting & color management:** Turn the ceiling light off, set a very dim dark-blue world background (`Strength = 0.02`), switch color management to `AgX` (`AgX - Punchy`, exposure around `-1.6` to `-2.1`), add subtle glowing screens/LED strips, and light the desk with warm key + cool cyan/blue rim area lights.

Download a Poly Haven wood material and generate the starter room scene:

```bash
python3 room-to-3d-reel/scripts/download_polyhaven.py weathered_brown_planks --res 2k --out ./textures/wood

blender -b --factory-startup --python-exit-code 1 \
  -P room-to-3d-reel/scripts/build_room_blockout.py -- \
  --width 3.4 --depth 3.9 --height 2.88 \
  --wood-dir ./textures/wood \
  --out ./room.blend \
  --render-preview ./preview.png \
  --engine cycles --samples 24 --pct 50
```
*(No dedicated GPU? Pass `--engine eevee` instead of `--engine cycles`.)*

### Step 3: Build Simple Low-Poly Characters

You don't need character sculpting or complex rigs to make engaging hosts:

- In EP05, the two desk characters are pure geometric primitives: an orange faceted icosphere cluster (core + 8 lobes + 2 feet) and a blue faceted icosphere topped with a slowly spinning 4-ray emissive star.
- Both get dark rounded-rectangle eyes (subdivided boxes) and **no mouth** — expressions come from simple procedural keyframes:
  - Gentle sine-wave breathing while listening
  - Subtle squash-and-stretch + micro-tilts while speaking
  - Small hop right at the start of their line
  - Randomized eye blinks every 2-4 seconds

[`build_room_blockout.py`](room-to-3d-reel/scripts/build_room_blockout.py) includes both starter characters (`CharA_Root` and `CharB_Root`), and [`render_camera_path.py`](room-to-3d-reel/scripts/render_camera_path.py) animates them automatically.

### Step 4: Smooth Camera Motion on a Catmull-Rom Path

Linear camera keyframes look robotic. Smooth cinematic glides use a **Catmull-Rom spline** through 4+ control points (`pos_pts` for camera position, `tgt_pts` for look-at target), eased with `smootherstep(u) = u^3 * (u * (6u - 15) + 10)`:

- Attach a `TRACK_TO` constraint (`-Z` forward, `Y` up) pointing at a moving Empty target, and lock physical depth of field (`f/2.8`) onto that same target.
- In a dialogue reel, combine smooth glides with speaker close-ups that cut `0.10 s` *before* each spoken line begins so the edit feels crisp and natural.
- Pass `--show-path` to [`render_camera_path.py`](room-to-3d-reel/scripts/render_camera_path.py) if you want to visualize the glowing 3D Catmull-Rom curve itself (just like EP05's camera-path behind-the-scenes beat).

### Step 5: Write the Dialogue Script First

Follow the **Voice-First, 3D-Second** rule: lock the script and record the voice *before* finalizing the animation timeline so you never have to stretch or freeze 3D footage.

- Aim for 12-20 crisp lines (~60-90 seconds total). EP05 has 20 spoken lines + a 1-second silent end card.
- If you write in Arabic (or another non-Latin language), spell technical tool names phonetically in your script so TTS pronounces them cleanly (for example: `بلندر`, `بولي هيفن`, `إف إف إم بيج`).
- Save your lines in `voice.json`:

```json
[
  {"id": "hook", "speaker": "CharA", "text": "How was this whole video made?"},
  {"id": "room", "speaker": "CharB", "text": "The entire room was built in Blender with Python code."}
]
```

### Step 6: Record One Multi-Speaker Take in Google AI Studio (Gemini TTS)

1. Open [Google AI Studio — Generate Speech](https://aistudio.google.com/generate-speech).
2. Select **Multi-speaker audio** and choose **Gemini Flash TTS**.
3. Pick two distinct voices — EP05 used **Charon** (Speaker 1) and **Kore** (Speaker 2).
4. Add a style direction so both speakers share one calm mood:
   - **English example:** `Two friends talking calmly in a quiet room at night, clear and natural pace, brief pause before each reply. Read the text word for word.`
   - **Egyptian Arabic style used in EP05:** `اتنين أصحاب بيتكلموا بهدوء في أوضة بالليل، بعامية مصرية طبيعية وواضحة، ببطء وثقة، ووقفة صغيرة قبل كل رد. اقروا النص بالظبط كلمة كلمة.`
5. Paste each line into its speaker's block (without `Speaker:` prefixes), click **Run**, and click **Download** to save `vo_raw.wav`.
6. *(Optional pacing polish)* If pauses between lines feel long, tighten dead air and nudge pacing cleanly without changing pitch:
   ```bash
   ffmpeg -y -i vo_raw.wav \
     -af "silenceremove=stop_periods=-1:stop_duration=0.28:stop_threshold=-45dB,atempo=1.10" \
     vo.wav
   ```
7. **Voice only — do not add background music.**

### Step 7: Get Exact Line Timings with `faster-whisper`

Run [`voice_timing.py`](room-to-3d-reel/scripts/voice_timing.py) on `voice.json` + `vo.wav`. It transcribes word timestamps locally, aligns them to your script (including Arabic letter normalization), and snaps line boundaries to actual RMS silence gaps (`< -45 dBFS`):

```bash
python3 room-to-3d-reel/scripts/voice_timing.py \
  --script ./voice.json \
  --audio ./vo.wav \
  --lang en \
  --out ./lines.json
```
*(Use `--lang ar` for Arabic — it automatically picks `large-v3-turbo`.)*

### Step 8: Render Numbered PNG Frames (Cycles GPU or Eevee)

**Always render numbered PNG frames (`frame_0001.png`, ...), never straight to MP4.** If your machine sleeps or crashes halfway through, you resume from the last rendered frame with `--start <N>` instead of starting over.

1. **Test 3 frames first** and inspect them visually:
   ```bash
   blender -b --factory-startup --python-exit-code 1 \
     -P room-to-3d-reel/scripts/render_camera_path.py -- \
     --blend ./room.blend --lines ./lines.json --out ./frames \
     --start 1 --end 3 --engine cycles --samples 20 --pct 50
   ```
2. **Full vertical render (`1080x1920`, `24 fps`):**
   ```bash
   blender -b --factory-startup --python-exit-code 1 \
     -P room-to-3d-reel/scripts/render_camera_path.py -- \
     --blend ./room.blend --lines ./lines.json --out ./frames \
     --engine cycles --samples 24 --pct 100
   ```

**Performance tips:**
- **With a dedicated GPU (NVIDIA RTX / Apple Silicon / AMD):** Use `--engine cycles --device auto`. The starter scripts automatically enable OptiX/CUDA/Metal/HIP + denoiser + adaptive sampling + `max_bounces = 4` + persistent data. `24-32` samples with denoising looks clean at 24 fps.
- **On a laptop without a dedicated GPU (slow machine):** Switch to `--engine eevee`. Eevee renders 10-30x faster on integrated graphics and still looks sharp for stylized rooms and low-poly characters.

### Step 9: Join Frames + Voice with FFmpeg (`1080x1920`, `-16 LUFS`)

This exact FFmpeg command works identically on **Linux, macOS, and Windows** (on Windows PowerShell, replace `\` line continuations with `` ` `` or put it on one line):

```bash
ffmpeg -y -thread_queue_size 64 -framerate 24 -i frames/frame_%04d.png -itsoffset 0.05 -i vo.wav \
  -vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1" \
  -af "loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000,aformat=channel_layouts=stereo,apad" \
  -map 0:v:0 -map 1:a:0 \
  -c:v libx264 -profile:v high -crf 18 -pix_fmt yuv420p \
  -c:a aac -b:a 192k \
  -shortest -movflags +faststart \
  episode.mp4
```

Or use the bundled wrappers that run this command and print resolution + loudness checks automatically:

```bash
# Linux / macOS / WSL
bash room-to-3d-reel/scripts/make_video.sh --frames ./frames --audio ./vo.wav --fps 24 --out ./episode.mp4
```

```powershell
# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File room-to-3d-reel\scripts\make_video.ps1 -Frames .\frames -Audio .\vo.wav -Fps 24 -Out .\episode.mp4
```

Verify loudness (target `-16 LUFS` ± 1 LU, true peak `<= -1.5 dBTP`):

```bash
ffmpeg -hide_banner -i episode.mp4 -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | tail -2
```

Need a smaller copy to send to your phone? Re-run with `--crf 26` (or `-Crf 26`).

---

## 4. Install the Reusable Agent Skill (`room-to-3d-reel`)

Want your AI coding agent to run this entire workflow on *your* room automatically? Clone this repo and copy [`room-to-3d-reel/`](room-to-3d-reel/) into your agent's skills folder.

### Linux and macOS (bash)

```bash
git clone https://github.com/mohamedjs/reels-guides
```

Then copy into the folder for your tool:

```bash
# Claude Code
mkdir -p ~/.claude/skills
cp -r reels-guides/ep05-behind-scenes/room-to-3d-reel ~/.claude/skills/

# Gemini CLI
mkdir -p ~/.gemini/skills
cp -r reels-guides/ep05-behind-scenes/room-to-3d-reel ~/.gemini/skills/

# Antigravity CLI (agy)
mkdir -p ~/.gemini/config/skills
cp -r reels-guides/ep05-behind-scenes/room-to-3d-reel ~/.gemini/config/skills/

# OpenAI Codex CLI (also read by Gemini CLI as an alias)
mkdir -p ~/.agents/skills
cp -r reels-guides/ep05-behind-scenes/room-to-3d-reel ~/.agents/skills/
```

*(Tip: If you use both Claude Code and Antigravity, you can keep skills once in `~/.claude/skills` and point `~/.gemini/config/skills.json` at it — see [`../ep02-skills/`](../ep02-skills/).)*

### Windows (PowerShell)

```powershell
git clone https://github.com/mohamedjs/reels-guides
```

Then copy into the folder for your tool:

```powershell
# Claude Code
New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null
Copy-Item -Recurse -Force reels-guides\ep05-behind-scenes\room-to-3d-reel "$HOME\.claude\skills\"

# Gemini CLI
New-Item -ItemType Directory -Force "$HOME\.gemini\skills" | Out-Null
Copy-Item -Recurse -Force reels-guides\ep05-behind-scenes\room-to-3d-reel "$HOME\.gemini\skills\"

# Antigravity CLI (agy)
New-Item -ItemType Directory -Force "$HOME\.gemini\config\skills" | Out-Null
Copy-Item -Recurse -Force reels-guides\ep05-behind-scenes\room-to-3d-reel "$HOME\.gemini\config\skills\"

# OpenAI Codex CLI
New-Item -ItemType Directory -Force "$HOME\.agents\skills" | Out-Null
Copy-Item -Recurse -Force reels-guides\ep05-behind-scenes\room-to-3d-reel "$HOME\.agents\skills\"
```

*(You can also install per-project by copying `room-to-3d-reel` into `.claude/skills/` or `.agents/skills/` inside your workspace.)*

### Use It

Start a **new** session in your agent inside an empty project folder with your room photos, and say:

```text
Turn these photos of my room into a 3D Blender explainer reel using the room-to-3d-reel skill.
```

---

## 5. Troubleshooting

| Problem | Cause & Fix |
|---|---|
| **Black frames** | 1) Exposure too low or lights missing — raise `sc.view_settings.exposure` (e.g. `-1.2` instead of `-2.1`) or verify `NightLights_Root` exists.<br>2) Wrong active camera or camera stuck inside a wall — confirm `sc.camera` is set and inspect a preview still.<br>3) Broken GPU driver with OptiX/CUDA — test with `--device cpu` or `--engine eevee`. |
| **Very slow renders** | Switch to `--engine eevee` on integrated GPUs. On Cycles: use `--samples 20` to `32`, enable adaptive sampling + denoiser, keep `max_bounces = 4`, enable `use_persistent_data = True`, and always verify drafts at `--pct 50` before rendering at `--pct 100`. |
| **Arabic text renders backwards, disconnected, or shows tofu boxes (`▯`)** | Blender's bundled Python does not ship Pillow (`PIL`) or Arabic shaping, and many Arabic fonts lack Latin glyphs/digits (`3D`, `PNG`, `.`). Generate 2D text overlays and monitor cards in **system Python** with `pip install pillow arabic-reshaper python-bidi`, and draw Arabic strings with an Arabic font and Latin/numbers with a separate monospace/sans font. |
| **Audio drift or off-beat cuts** | 1) Make sure FFmpeg `-framerate` matches Blender's `--fps` (both `24`).<br>2) AAC adds ~23 ms of encoder priming delay; `-itsoffset 0.05` + `0.10 s` visual cut lead keeps dialogue visually tight.<br>3) If `faster-whisper` misses a very short opening word, check the printed alignment table from `voice_timing.py` and adjust that single `start`/`end` timestamp in `lines.json`. |
| **Running out of disk space** | 2,000 high-res PNG frames can take 2-5 GB. Keep PNG compression at `15-50`, pass `--out` pointing to a drive with plenty of free space, and delete the `frames/` folder only after you play back and verify the final `episode.mp4`. |

---

## Files in This Folder

| Path | Description |
|---|---|
| [`README.md`](README.md) | This full English guide (Windows, macOS, Linux) |
| [`room-to-3d-reel/SKILL.md`](room-to-3d-reel/SKILL.md) | Agent skill instructions and trigger metadata |
| [`room-to-3d-reel/scripts/download_polyhaven.py`](room-to-3d-reel/scripts/download_polyhaven.py) | Stdlib Poly Haven CC0 texture downloader (Diffuse, Roughness/ARM, `nor_gl` + MD5 check) |
| [`room-to-3d-reel/scripts/build_room_blockout.py`](room-to-3d-reel/scripts/build_room_blockout.py) | Parametric Blender room, desk, Poly Haven PBR hookup, low-poly characters, night lights |
| [`room-to-3d-reel/scripts/render_camera_path.py`](room-to-3d-reel/scripts/render_camera_path.py) | Catmull-Rom spline camera path + optional `lines.json` speaker cuts & PNG frame renderer |
| [`room-to-3d-reel/scripts/voice_timing.py`](room-to-3d-reel/scripts/voice_timing.py) | `faster-whisper` word alignment + RMS silence-gap snapping (`voice.json` + `vo.wav` → `lines.json`) |
| [`room-to-3d-reel/scripts/make_video.sh`](room-to-3d-reel/scripts/make_video.sh) | FFmpeg frame + voice joiner (`1080x1920`, `-16 LUFS`, no music) for Linux / macOS / WSL |
| [`room-to-3d-reel/scripts/make_video.ps1`](room-to-3d-reel/scripts/make_video.ps1) | FFmpeg frame + voice joiner (`1080x1920`, `-16 LUFS`, no music) for Windows PowerShell |
