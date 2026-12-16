import test from 'node:test';
import assert from 'node:assert/strict';
import { Path2D } from '../src/animation/Path.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} !~ ${b}`);

test('straight path has the right length, endpoints and heading', () => {
  const p = new Path2D([[0, 0], [10, 0]]);
  near(p.length, 10);
  const start = p.sample(0);
  const mid = p.sample(5);
  const end = p.sample(10);
  near(start.x, 0);
  near(mid.x, 5);
  near(end.x, 10);
  near(mid.yaw, Math.PI / 2); // heading +x
});

test('heading follows yaw = atan2(dx, dz)', () => {
  const p = new Path2D([[0, 0], [0, 10]]);
  near(p.sample(3).yaw, 0); // +z
  const q = new Path2D([[0, 0], [0, -10]]);
  near(Math.abs(q.sample(3).yaw), Math.PI); // -z
});

test('the spline passes through every waypoint', () => {
  const points = [[0, 0], [10, 0], [12, 4], [12, 14]];
  const p = new Path2D(points, { samplesPerSegment: 40 });
  for (const [px, pz] of points) {
    let best = Infinity;
    for (let d = 0; d <= p.length; d += p.length / 2000) {
      const s = p.sample(d);
      best = Math.min(best, Math.hypot(s.x - px, s.z - pz));
    }
    assert.ok(best < 0.05, `waypoint (${px}, ${pz}) missed by ${best}`);
  }
});

test('sampling is constant-speed: equal distance steps move equal amounts', () => {
  const p = new Path2D([[0, 0], [10, 0], [12, 4], [12, 14]], { samplesPerSegment: 40 });
  const step = 0.5;
  let prev = p.sample(0);
  for (let d = step; d <= p.length; d += step) {
    const cur = p.sample(d);
    const moved = Math.hypot(cur.x - prev.x, cur.z - prev.z);
    assert.ok(moved > step * 0.9 && moved <= step + 1e-6, `moved ${moved} at ${d}`);
    prev = cur;
  }
});

test('distances outside [0, length] clamp to the ends', () => {
  const p = new Path2D([[0, 0], [10, 0]]);
  near(p.sample(-5).x, 0);
  near(p.sample(500).x, 10);
});

test('invalid input is rejected', () => {
  assert.throws(() => new Path2D([[0, 0]]), /at least 2/);
  assert.throws(() => new Path2D([[1, 1], [1, 1]]), /identical/);
});
