# Roblox Animation Studio

A small, hackable studio for making animated shorts with a **procedural Roblox-inspired 3D character** in a **low-poly town**, built with [Three.js](https://threejs.org/) and plain JavaScript. Preview it live in the browser, or render it to a video file with FFmpeg.

> **Not affiliated with Roblox.** This is an independent fan-style project. All geometry is generated in code; no Roblox assets are used.

## What's in v0.1.0

| Feature | Where | Notes |
| --- | --- | --- |
| Procedural blocky character | `src/character/RobloxCharacter.js` | Built from boxes only (torso, head with canvas-drawn face, cap, arms, legs). No model files. |
| Low-poly town | `src/world/Town.js` | Seeded and deterministic: 8 blocks of houses, a plaza with a fountain, roads, lamps, trees, drifting clouds. |
| Walk animation | `src/character/walkPose.js` | Procedural cycle. Stride length is tied to ground speed so feet roughly match the road; the lower foot is kept on the ground. Also an idle pose and a wave. |
| Controllable camera | `src/camera/` | Cinematic mode (shot list: static, dolly, follow, orbit) and a free mouse-orbit mode. |
| Scene animation system | `src/animation/` | Keyframe tracks with easing, events, scrubbing and looping. State is a pure function of time. |
| Video pipeline | `scripts/render.mjs` | Headless Chrome renders exact frames, FFmpeg encodes them to `.mp4` or `.gif`. |

### Known limitations

- The walk cycle is a simple sine-based pose. There is no inverse kinematics, so feet can slide slightly (the stride is matched to the average speed, not to each foot).
- Characters are boxes with no knees or elbows, like the classic R6 look.
- One character and one demo scene. Scenes are written in code (see below), not loaded from a file.
- No audio, no UI for editing the timeline.
- Software (CPU) WebGL is used when no GPU is available, so offline renders can be slow.

## Quick start

Requirements: **Node.js 18+**. For video rendering also **FFmpeg** on your `PATH`.

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173). The demo plays automatically: the character walks through town, the camera cuts between five shots, and the character waves at the end.

### Controls

| Input | Action |
| --- | --- |
| `Space` | Play / pause |
| `R` | Restart |
| `F` | Toggle cinematic / free camera |
| `←` / `→` | Seek 1 second |
| Timeline slider | Scrub |
| Free camera: left-drag / right-drag / wheel | Orbit / pan / zoom |

## Render a video

```bash
npm run render                     # 1280x720, 30 fps -> out/demo.mp4
npm run render -- --width 1920 --height 1080 --fps 60 --out out/demo-1080p.mp4
npm run render -- --duration 5 --out out/preview.gif --fps 15 --width 640 --height 360
```

How it works:

1. Starts the Vite dev server.
2. Opens the app in headless Chrome at `?render=1` (no UI, fixed canvas size).
3. For each frame it calls `window.__studio.renderFrameAt(t)`, which seeks the timeline to exactly `t` and returns a PNG.
4. Pipes the PNGs into `ffmpeg` (H.264 + yuv420p for `.mp4`).

Because every frame is a pure function of its timestamp, the video matches the live preview and doesn't depend on how fast your machine is.

Run `npm run render -- --help` for all options. Useful environment variables:

- `FFMPEG_PATH`: path to the `ffmpeg` binary.
- `CHROME_PATH`: use an existing Chrome/Chromium instead of the one Puppeteer downloads (set `PUPPETEER_SKIP_DOWNLOAD=true` when installing to skip that download).

Troubleshooting: if the render fails with a WebGL error, make sure Chrome can start headless on your machine, or try `--chrome` with a different Chrome build. Large sizes with software WebGL are slow; start with `--width 960 --height 540 --fps 24`.

## Project structure

```
index.html              App shell
src/
  main.js               Entry point: interactive mode and ?render=1 mode
  studio/Studio.js      Renderer, scene, lights, loop, renderFrameAt()
  character/            RobloxCharacter (Three.js) + walkPose (pure math)
  world/Town.js         Procedural low-poly town
  camera/               CinematicCamera (Three.js) + shots (pure math)
  animation/            Timeline, Track, Path2D, easing (no Three.js)
  scenes/               demoPlan (pure data) + demoScene (wiring)
  ui/controls.js        On-screen controls and keyboard shortcuts
scripts/
  render.mjs            Headless render + FFmpeg pipeline
  lib/ffmpeg.mjs        FFmpeg process wrapper
tests/                  Node test runner tests (`npm test`)
```

Code that doesn't need Three.js is kept in plain modules so it can be unit tested in Node.

## Making your own scene

A scene is a `Timeline` with tracks, plus a list of camera shots:

```js
const timeline = new Timeline({ duration: 10 });

// A track animates a number or an [x, y, z] array. The easing on a key shapes the
// segment that starts at that key.
timeline.addTrack({
  name: 'walkDistance',
  keys: [
    { t: 0, v: 0, ease: 'easeIn' },
    { t: 2, v: 6 },
    { t: 10, v: 30 },
  ],
  apply: (value) => { state.distance = value; },
});

timeline.addEvent(5, () => console.log('halfway'));   // fires when playback crosses t=5

// Camera shots (see src/camera/shots.js for all fields)
const shots = [
  { name: 'Wide', type: 'dolly', start: 0, end: 4, from: [-40, 8, 30], to: [-30, 5, 20], lookAt: 'subject', fov: 50 },
  { name: 'Orbit', type: 'orbit', start: 4, end: 10, radius: 4, height: 2, startAngle: 0, endAngle: Math.PI, fov: 55 },
];
```

`src/scenes/demoPlan.js` and `src/scenes/demoScene.js` are a complete working example.

## Development

```bash
npm test          # unit tests (Node's built-in test runner)
npm run build     # production build into dist/
```

The tests cover the animation core (tracks, events, looping), path sampling, walk-pose math (including foot/ground contact), camera shot math, the demo plan (the walk ends exactly at the path end, speed is continuous, every shot is valid), and the FFmpeg encoder (writes a real `.mp4` when FFmpeg is installed). They do not exercise WebGL output.

## Roadmap ideas

- Knees and elbows, or simple IK for foot planting
- More characters, accessories and custom colours from the URL
- More animations (run, jump, sit) and animation blending
- Scene files (JSON) instead of code-defined scenes
- A timeline editor UI
- Audio track muxing in the render step

## License

[MIT](LICENSE)
