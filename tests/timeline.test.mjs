import test from 'node:test';
import assert from 'node:assert/strict';
import { Timeline, Track } from '../src/animation/Timeline.js';
import { easings, getEasing } from '../src/animation/easing.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} !~ ${b}`);

test('easings map 0 -> 0 and 1 -> 1', () => {
  for (const [name, fn] of Object.entries(easings)) {
    near(fn(0), 0);
    near(fn(1), 1);
    assert.ok(fn(0.5) >= 0 && fn(0.5) <= 1, name);
  }
  assert.throws(() => getEasing('nope'), /Unknown easing/);
});

test('Track interpolates numbers and vectors and clamps outside the keys', () => {
  const noop = () => {};
  const num = new Track({ keys: [{ t: 1, v: 10 }, { t: 3, v: 20 }], apply: noop });
  assert.equal(num.evaluate(0), 10);
  assert.equal(num.evaluate(2), 15);
  assert.equal(num.evaluate(9), 20);

  const vec = new Track({ keys: [{ t: 0, v: [0, 10] }, { t: 2, v: [4, 20] }], apply: noop });
  assert.deepEqual(vec.evaluate(1), [2, 15]);
});

test('the easing on a key shapes the segment that starts at it', () => {
  const t = new Track({ keys: [{ t: 0, v: 0, ease: 'easeIn' }, { t: 1, v: 1 }], apply: () => {} });
  near(t.evaluate(0.5), 0.25);
});

test('Track validates its keyframes', () => {
  const apply = () => {};
  assert.throws(() => new Track({ keys: [], apply }), /at least one/);
  assert.throws(() => new Track({ keys: [{ t: 1, v: 0 }, { t: 1, v: 1 }], apply }), /strictly increasing/);
  assert.throws(() => new Track({ keys: [{ t: 0, v: 0, ease: 'bogus' }], apply }), /Unknown easing/);
});

test('seek is deterministic: the result depends only on t', () => {
  const seen = [];
  const tl = new Timeline({ duration: 10 });
  tl.addTrack({ keys: [{ t: 0, v: 0 }, { t: 10, v: 100 }], apply: (v) => seen.push(v) });
  tl.seek(5, { silent: true });
  tl.seek(1, { silent: true });
  tl.seek(5, { silent: true });
  assert.equal(seen[0], 50);
  assert.equal(seen[2], 50);
  assert.equal(seen[1], 10);
});

test('seek clamps to [0, duration] and calls onApply', () => {
  const tl = new Timeline({ duration: 4 });
  let applied = null;
  tl.onApply = (t) => (applied = t);
  assert.equal(tl.seek(99), 4);
  assert.equal(applied, 4);
  assert.equal(tl.seek(-5), 0);
});

test('events fire once when playback crosses them, in order', () => {
  const tl = new Timeline({ duration: 10 });
  const fired = [];
  tl.addEvent(5, () => fired.push('b'));
  tl.addEvent(2, () => fired.push('a'));
  tl.playing = true;
  tl.update(1);
  assert.deepEqual(fired, []);
  tl.update(2.5); // 3.5, crosses t=2
  assert.deepEqual(fired, ['a']);
  tl.update(3); // 6.5, crosses t=5
  assert.deepEqual(fired, ['a', 'b']);
  tl.update(1);
  assert.deepEqual(fired, ['a', 'b']); // not fired again
});

test('silent seeks and backwards seeks do not fire events', () => {
  const tl = new Timeline({ duration: 10 });
  let n = 0;
  tl.addEvent(5, () => n++);
  tl.seek(8, { silent: true });
  assert.equal(n, 0);
  tl.seek(2);
  assert.equal(n, 0);
  tl.seek(6); // moving forward across 5 from a non-silent position
  assert.equal(n, 1);
});

test('non-looping timeline stops at the end and reports it', () => {
  const tl = new Timeline({ duration: 2 });
  let ended = 0;
  tl.onEnd = () => ended++;
  tl.playing = true;
  tl.update(5);
  assert.equal(tl.time, 2);
  assert.equal(tl.playing, false);
  assert.equal(ended, 1);
});

test('looping timeline wraps around and fires events in each loop', () => {
  const tl = new Timeline({ duration: 4, loop: true });
  let n = 0;
  tl.addEvent(1, () => n++);
  tl.playing = true;
  tl.update(3); // 0 -> 3 : fires once
  assert.equal(n, 1);
  tl.update(2); // 3 -> 5 wraps to 1 : fires again at t=1 of the next loop
  near(tl.time, 1);
  assert.equal(n, 2);
});

test('play() after the end restarts from the beginning', () => {
  const tl = new Timeline({ duration: 2 });
  tl.seek(2, { silent: true });
  tl.play();
  assert.equal(tl.time, 0);
  assert.equal(tl.playing, true);
});

test('Timeline requires a positive duration', () => {
  assert.throws(() => new Timeline({ duration: 0 }), /duration/);
  assert.throws(() => new Timeline(), /duration/);
});
