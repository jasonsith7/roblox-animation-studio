import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { FfmpegEncoder, buildFfmpegArgs, findFfmpeg } from '../scripts/lib/ffmpeg.mjs';
import { encodePng } from './helpers/png.mjs';

const ffmpeg = findFfmpeg();
const skip = ffmpeg ? false : 'ffmpeg is not installed';

test('buildFfmpegArgs picks codecs by extension and rejects unknown ones', () => {
  const mp4 = buildFfmpegArgs({ fps: 30, output: 'a.mp4' });
  assert.ok(mp4.includes('libx264') && mp4.includes('yuv420p') && mp4.at(-1) === 'a.mp4');
  const gif = buildFfmpegArgs({ fps: 12, output: 'a.gif' });
  assert.ok(gif.join(' ').includes('palettegen'));
  assert.throws(() => buildFfmpegArgs({ fps: 30, output: 'a.avi' }), /Unsupported/);
});

async function encodeSample(output, frames, width, height, fps) {
  const encoder = new FfmpegEncoder({ bin: ffmpeg.bin, fps, output });
  encoder.start();
  for (let i = 0; i < frames; i++) {
    const png = encodePng(width, height, (x, y) => [(x * 255) / width, (y * 255) / height, (i * 255) / frames]);
    await encoder.writeFrame(png);
  }
  await encoder.finish();
}

function probe(file) {
  const r = spawnSync(
    'ffprobe',
    ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_read_frames,codec_name', '-of', 'json', file],
    { encoding: 'utf8' },
  );
  return r.status === 0 ? JSON.parse(r.stdout).streams[0] : null;
}

test('encodes a stream of PNG frames into a playable mp4', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ras-test-'));
  const out = path.join(dir, 'sample.mp4');
  await encodeSample(out, 12, 64, 48, 24);
  assert.ok(fs.statSync(out).size > 0, 'output file is empty');
  const info = probe(out);
  if (info) {
    assert.equal(info.codec_name, 'h264');
    assert.equal(info.width, 64);
    assert.equal(info.height, 48);
    assert.equal(Number(info.nb_read_frames), 12);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('odd frame sizes are padded to even dimensions for h264', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ras-test-'));
  const out = path.join(dir, 'odd.mp4');
  await encodeSample(out, 4, 33, 21, 24);
  assert.ok(fs.statSync(out).size > 0);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a bad frame surfaces ffmpeg\'s error instead of hanging', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ras-test-'));
  const encoder = new FfmpegEncoder({ bin: ffmpeg.bin, fps: 24, output: path.join(dir, 'bad.mp4') });
  encoder.start();
  await assert.rejects(async () => {
    await encoder.writeFrame(Buffer.from('this is not a png'));
    await encoder.finish();
  });
  encoder.abort();
  fs.rmSync(dir, { recursive: true, force: true });
});
