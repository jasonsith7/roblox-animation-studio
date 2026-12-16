import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';

/** Returns { bin, version } if ffmpeg can be run, otherwise null. */
export function findFfmpeg(bin = process.env.FFMPEG_PATH || 'ffmpeg') {
  const result = spawnSync(bin, ['-version'], { encoding: 'utf8' });
  if (result.error || result.status !== 0) return null;
  return { bin, version: (result.stdout || '').split('\n')[0] };
}

/**
 * ffmpeg arguments that read a stream of PNG images from stdin and write
 * `output`. The container/codec is chosen from the file extension (.mp4 or .gif).
 */
export function buildFfmpegArgs({ fps, output, crf = 18, preset = 'medium' }) {
  const input = ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', 'pipe:0'];
  const ext = path.extname(output).toLowerCase();
  if (ext === '.mp4') {
    return [
      ...input,
      // libx264 + yuv420p need even dimensions.
      '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v', 'libx264',
      '-preset', preset,
      '-crf', String(crf),
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      output,
    ];
  }
  if (ext === '.gif') {
    return [...input, '-vf', 'split[a][b];[a]palettegen[p];[b][p]paletteuse', '-loop', '0', output];
  }
  throw new Error(`Unsupported output format "${ext}". Use .mp4 or .gif`);
}

/** Streams PNG frames into an ffmpeg process. */
export class FfmpegEncoder {
  constructor({ bin = process.env.FFMPEG_PATH || 'ffmpeg', ...options }) {
    this.bin = bin;
    this.args = buildFfmpegArgs(options);
    this.stderr = '';
    this._error = null;
  }

  start() {
    this.proc = spawn(this.bin, this.args, { stdio: ['pipe', 'ignore', 'pipe'] });
    this.proc.stderr.on('data', (d) => {
      this.stderr += d;
    });
    this.proc.stdin.on('error', (e) => {
      this._error = e; // typically EPIPE when ffmpeg exits early; reported with its stderr below
    });
    this.exit = new Promise((resolve) => {
      this.proc.on('error', (e) => {
        this._error = e;
        resolve(-1);
      });
      this.proc.on('close', (code) => resolve(code));
    });
  }

  async writeFrame(png) {
    if (this._error) throw new Error(`ffmpeg failed: ${this._error.message}\n${this.stderr}`);
    if (!this.proc.stdin.write(png)) await this._waitDrain();
  }

  _waitDrain() {
    return new Promise((resolve, reject) => {
      const stdin = this.proc.stdin;
      const cleanup = () => {
        stdin.off('drain', onDrain);
        stdin.off('close', onClose);
      };
      const onDrain = () => {
        cleanup();
        resolve();
      };
      const onClose = () => {
        cleanup();
        reject(new Error(`ffmpeg closed its input early:\n${this.stderr}`));
      };
      stdin.once('drain', onDrain);
      stdin.once('close', onClose);
    });
  }

  async finish() {
    this.proc.stdin.end();
    const code = await this.exit;
    if (code !== 0) throw new Error(`ffmpeg exited with code ${code}\n${this.stderr}`);
  }

  abort() {
    if (this.proc && !this.proc.killed) this.proc.kill('SIGKILL');
  }
}
