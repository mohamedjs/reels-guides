# THE ROBOT WHO KICKED THE SUN

Make a 15-second animated short film in real-time 3D code. It should make someone stop scrolling, understand the story with no words, and want to watch it again.

## The story

A stormy meadow, almost dark. A small, round, slightly clumsy robot runs through waist-high grass and wild flowers, dribbling a dull, cold, grey ball in front of its feet. Wind flattens the grass, rain slants across the frame, and the robot is having the time of its life.

Lightning strikes the ball. The robot jumps back. The ball cracks with light, hums, and wakes up: it is a tiny sun. Wherever it rolls, the grass turns gold and flowers burst open behind it.

The robot looks at the ball, looks up at the black sky, and understands. It takes a run-up and kicks. The ball rips a hole through the storm, the clouds peel open around it, and daylight pours across the whole valley in one sweeping wave. Final image: the robot, tiny, in an endless blooming meadow, waving up at the sun it just put there.

Beats (450 frames, 30 fps):
- 0-3.5 s: the run. Robot and ball are already moving on frame 0. The first frame must be striking on its own.
- 3.5-6 s: the strike, the recoil, the ball waking up.
- 6-9 s: the ball rolls, colour and flowers spread in its trail, the robot looks up.
- 9-11 s: run-up, kick, launch.
- 11-15 s: the sky opens, the light wave crosses the valley, the wide final shot holds.

## The look: painted anime background art

Every frame should read as a hand-painted background from a high-budget anime feature, not as a game-engine screenshot. Towering sculpted cumulus with cool violet shadows. Saturated, deliberate colour. Foliage broken into painterly flecks of light, with crisp shapes in the foreground, a moving middle distance and soft hazy ridges far away. Light that blooms gently around the brightest clouds. The robot is a clean, appealing, cel-shaded character with a readable silhouette and an expressive face or eyes.

## What we will judge

1. Character: the run has weight, the feet do not slide, anticipation and follow-through are visible, and the emotion reads.
2. Contact: the ball rolls at the speed it travels, the foot really meets the ball, the grass bends around both.
3. Weather and light: one coherent change from storm to sun that affects sky, ground, plants and robot together.
4. Camera: directed like a film, with purposeful shots. No aimless orbit.
5. Beauty: composition, colour, depth and detail in any paused frame.

## Tools

- `three` 0.187, `weedsjs` (all plants, grass and contact bending) and `allweatherjs` (sky, clouds, rain, storm, lightning) are installed. You must use both libraries for what they are good at. Their source, docs and demos are in `vendor/`. Read them before you design.
- Everything else is procedural code by you. No downloaded models, textures, images, fonts or video, and no other libraries.
- Use `THREE.WebGPURenderer` with its native WebGPU backend. Both libraries have been verified together that way on this machine. The WebGL fallback inside `WebGPURenderer` cannot run the AllWeatherJS sky. The GPU is an RTX 2050 with 4 GB of memory, so budget your buffers and render targets.

## Technical contract

- Replace the stub in `src/main.js`. Add files under `src/` as you like.
- Canvas 1920x1080, pixel ratio 1. Nothing on the page except the canvas. No text, UI, logo or audio.
- Set `window.sceneReady = true` when loading is done.
- `await window.renderFrame(i)` draws frame `i` (0-449) at time `i / 30` and resolves when it is on the canvas. It must be deterministic. Never read the wall clock and seed all randomness. Frames are normally requested in order, but a jump to any frame must also work, so step or evaluate your simulation internally.
- Frames are rendered offline, so quality matters more than real-time speed. Stay under about 1 second per frame.
- `node tools/capture.mjs --frames 0,120,300` writes PNGs to `shots/`. `--all` renders the film. Do not edit this tool. If you can view images, look at your frames often, fix what looks wrong, and check motion with consecutive frames.

## Rules

- Work alone in this folder. Do not read or write any other project, do not delegate to other agents or models, and do not log this task anywhere. These rules replace any general instructions about delegation or logging.
- Nobody will answer questions. Make your own decisions.
- The user's own Chrome and other apps are running on this machine. Never use `pkill` or `killall`. Stop only processes you started, by their PID.
- Hard limit: 60 minutes. Run `date` now and check it regularly. Keep a working version at all times. Stop when the film is finished and the full capture runs without errors.
