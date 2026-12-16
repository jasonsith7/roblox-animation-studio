import { clamp, getEasing, lerp } from './easing.js';

const cloneValue = (v) => (Array.isArray(v) ? v.slice() : v);

function interpolate(a, b, u) {
  if (typeof a === 'number') return lerp(a, b, u);
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) {
      throw new Error('Keyframe vectors must have the same length');
    }
    return a.map((x, i) => lerp(x, b[i], u));
  }
  throw new Error(`Unsupported keyframe value: ${a}`);
}

/**
 * A track animates one value over time with keyframes.
 * Values are numbers or arrays of numbers. The easing on a key shapes the
 * segment that STARTS at that key.
 */
export class Track {
  constructor({ name = 'track', keys, apply }) {
    if (!Array.isArray(keys) || keys.length === 0) {
      throw new Error(`Track "${name}" needs at least one keyframe`);
    }
    if (typeof apply !== 'function') throw new Error(`Track "${name}" needs an apply(value, time) function`);
    for (let i = 1; i < keys.length; i++) {
      if (!(keys[i].t > keys[i - 1].t)) {
        throw new Error(`Track "${name}": keyframe times must be strictly increasing`);
      }
    }
    this.name = name;
    this.apply = apply;
    this.keys = keys.map((k) => ({ t: k.t, v: cloneValue(k.v), ease: k.ease ?? 'linear' }));
    this.keys.forEach((k) => getEasing(k.ease)); // fail early on unknown easing names
  }

  evaluate(t) {
    const keys = this.keys;
    if (t <= keys[0].t) return cloneValue(keys[0].v);
    const last = keys[keys.length - 1];
    if (t >= last.t) return cloneValue(last.v);
    let i = 0;
    while (keys[i + 1].t < t) i++;
    const a = keys[i];
    const b = keys[i + 1];
    const u = (t - a.t) / (b.t - a.t);
    return interpolate(a.v, b.v, getEasing(a.ease)(u));
  }
}

/**
 * Deterministic scene timeline: the state at time t depends only on t, never on
 * how many frames were rendered before. That is what makes scrubbing and
 * offline video rendering match the live preview.
 */
export class Timeline {
  constructor({ duration, loop = false } = {}) {
    if (!(duration > 0)) throw new Error('Timeline needs a duration > 0');
    this.duration = duration;
    this.loop = loop;
    this.speed = 1;
    this.time = 0;
    this.playing = false;
    this.tracks = [];
    this.events = [];
    this.onApply = null; // (t) => void, called after every seek once tracks are applied
    this.onEnd = null; // () => void, called when a non-looping timeline reaches the end
    this._lastTime = -Infinity;
  }

  addTrack(trackOrOptions) {
    const track = trackOrOptions instanceof Track ? trackOrOptions : new Track(trackOrOptions);
    this.tracks.push(track);
    return track;
  }

  /** Run fn(t, timeline) once each time playback crosses time t going forward. */
  addEvent(t, fn, name = 'event') {
    this.events.push({ t, fn, name });
    this.events.sort((a, b) => a.t - b.t);
  }

  seek(time, { silent = false } = {}) {
    const t = clamp(time, 0, this.duration);
    const prev = this._lastTime;
    this._lastTime = t;
    this.time = t;
    for (const track of this.tracks) track.apply(track.evaluate(t), t);
    if (this.onApply) this.onApply(t);
    if (!silent && t > prev) this._fireEvents(prev, t);
    return t;
  }

  _fireEvents(from, to) {
    for (const e of this.events) {
      if (e.t > from && e.t <= to) e.fn(e.t, this);
    }
  }

  update(dt) {
    if (!this.playing) return;
    const t = this.time + dt * this.speed;
    if (t < this.duration) {
      this.seek(t);
      return;
    }
    this.seek(this.duration); // fires any remaining events
    if (this.loop) {
      this._lastTime = -Infinity; // allow events at the start of the next loop
      this.seek(t % this.duration);
    } else {
      this.playing = false;
      if (this.onEnd) this.onEnd();
    }
  }

  play() {
    if (!this.loop && this.time >= this.duration) this.restart();
    this.playing = true;
  }

  pause() {
    this.playing = false;
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  restart() {
    this.seek(0, { silent: true });
    this._lastTime = -Infinity;
    this.playing = true;
  }
}
