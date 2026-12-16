#!/usr/bin/env node
// Offline video renderer.
//
//   1. starts the Vite dev server,
//   2. opens the app in headless Chrome with ?render=1,
//   3. for every frame asks the page to render the scene at an exact time and
//      return a PNG,
//   4. pipes the PNGs into ffmpeg.
//
// Usage: npm run render -- [options]   (see --help)

import { parseArgs } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FfmpegEncoder, findFfmpeg } from './lib/ffmpeg.mjs';

const HELP = `
Render the demo scene to a video file.

  npm run render -- [options]

Options:
  --out <file>       Output file, .mp4 or .gif          (default: out/demo.mp4)
  --width <px>       Frame width                         (default: 1280)
  --height <px>      Frame height                        (default: 720)
  --fps <n>          Frames per second                   (default: 30)
  --start <sec>      Start time in the scene             (default: 0)
  --duration <sec>   Length to render                    (default: rest of the scene)
  --crf <n>          x264 quality, lower is better       (default: 18; mp4 only)
  --chrome <path>    Chrome/Chromium executable          (default: $CHROME_PATH or Puppeteer's own)
  --port <n>         Dev server port                     (default: 5173)
  --help             Show this help

Environment:
  FFMPEG_PATH   path to the ffmpeg binary (default: ffmpeg on PATH)
  CHROME_PATH   path to a Chrome/Chromium executable
`;

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: 'out/demo.mp4' },
    width: { type: 'string', default: '1280' },
    height: { type: 'string', default: '720' },
    fps: { type: 'string', default: '30' },
    start: { type: 'string', default: '0' },
    duration: { type: 'string' },
    crf: { type: 'string', default: '18' },
    chrome: { type: 'string' },
    port: { type: 'string', default: '5173' },
    help: { type: 'boolean', default: false },
  },
});

if (values.help) {
  console.log(HELP);
  process.exit(0);
}

const width = Number(values.width);
const height = Number(values.height);
const fps = Number(values.fps);
const startTime = Number(values.start);
for (const [name, v] of Object.entries({ width, height, fps })) {
  if (!Number.isFinite(v) || v <= 0) fail(`--${name} must be a positive number`);
}
if (!Number.isFinite(startTime) || startTime < 0) fail('--start must be >= 0');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(values.out);

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

const ffmpeg = findFfmpeg();
if (!ffmpeg) {
  fail('ffmpeg was not found. Install it (https://ffmpeg.org/download.html) or set FFMPEG_PATH.');
}

let vite;
let puppeteer;
try {
  vite = await import('vite');
  puppeteer = (await import('puppeteer')).default;
} catch (err) {
  fail(`Missing dependencies (${err.message}). Run "npm install" first.`);
}

fs.mkdirSync(path.dirname(output), { recursive: true });

console.log(`Using ${ffmpeg.version}`);
const server = await vite.createServer({
  root,
  logLevel: 'warn',
  server: { port: Number(values.port), open: false },
});
await server.listen();
const url = server.resolvedUrls?.local?.[0] ?? `http://localhost:${values.port}/`;

let browser;
let encoder;
try {
  browser = await puppeteer.launch({
    headless: true,
    executablePath: values.chrome || process.env.CHROME_PATH || undefined,
    args: [
      '--no-sandbox',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader', // software WebGL fallback for machines without a usable GPU
      '--enable-unsafe-swiftshader',
      `--window-size=${width},${height}`,
    ],
  });
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('[page error]', e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.error('[page console]', m.text());
  });

  await page.goto(`${url}?render=1&w=${width}&h=${height}`, { waitUntil: 'load' });
  try {
    await page.waitForFunction('window.__studio || window.__studioError', { timeout: 60000 });
  } catch {
    throw new Error('The page did not become ready within 60s.');
  }
  const pageError = await page.evaluate(() => window.__studioError);
  if (pageError) throw new Error(`The scene failed to start in headless Chrome: ${pageError}`);

  const sceneDuration = await page.evaluate(() => window.__studio.duration);
  const duration = values.duration ? Number(values.duration) : sceneDuration - startTime;
  if (!(duration > 0)) fail('Nothing to render: check --start and --duration');
  const totalFrames = Math.round(duration * fps);

  encoder = new FfmpegEncoder({
    bin: ffmpeg.bin,
    fps,
    output,
    crf: Number(values.crf),
  });
  encoder.start();

  console.log(`Rendering ${totalFrames} frames (${duration.toFixed(2)}s @ ${fps} fps, ${width}x${height}) -> ${output}`);
  const began = Date.now();
  for (let i = 0; i < totalFrames; i++) {
    const t = startTime + i / fps;
    const dataUrl = await page.evaluate((time) => window.__studio.renderFrameAt(time), t);
    await encoder.writeFrame(Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
    if (i % 5 === 0 || i === totalFrames - 1) {
      const pct = (((i + 1) / totalFrames) * 100).toFixed(0);
      const elapsed = (Date.now() - began) / 1000;
      process.stderr.write(`\r  frame ${i + 1}/${totalFrames} (${pct}%)  ${elapsed.toFixed(0)}s elapsed   `);
    }
  }
  process.stderr.write('\n');
  await encoder.finish();
  console.log(`Done: ${output}`);
} catch (err) {
  encoder?.abort();
  console.error(`\nRender failed: ${err.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server.close();
}
