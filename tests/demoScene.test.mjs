import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDemoPlan, WALK_SPEED } from '../src/scenes/demoPlan.js';
import { Timeline } from '../src/animation/Timeline.js';
import { evaluateShot, findShot, localToWorld, validateShots } from '../src/camera/shots.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} !~ ${b}`);

function distanceTrack(plan) {
  let d = 0;
  const tl = new Timeline({ duration: plan.duration });
  tl.addTrack({ keys: plan.distanceKeys, apply: (v) => (d = v) });
  return { tl, read: (t) => (tl.seek(t, { silent: true }), d) };
}

test('the walk covers exactly the whole path', () => {
  const plan = buildDemoPlan();
  const { read } = distanceTrack(plan);
  near(read(0), 0);
  near(read(plan.times.start), 0);
  near(read(plan.times.t3), plan.path.length);
  near(read(plan.duration), plan.path.length);
});

test('distance never goes backwards and speed is continuous (no jerk at the ramps)', () => {
  const plan = buildDemoPlan();
  const { read } = distanceTrack(plan);
  const dt = 1e-3;
  let prevSpeed = 0;
  for (let t = dt; t < plan.duration; t += 0.01) {
    const speed = (read(t + dt) - read(t)) / dt;
    assert.ok(speed >= -1e-9, `negative speed at ${t}`);
    assert.ok(speed <= WALK_SPEED + 1e-2, `speed ${speed} exceeds cruise at ${t}`);
    assert.ok(Math.abs(speed - prevSpeed) < 0.1, `speed jump at ${t}: ${prevSpeed} -> ${speed}`);
    prevSpeed = speed;
  }
  near((read(10 + dt) - read(10)) / dt, WALK_SPEED, 1e-3);
});

test('shots are valid, contiguous, and cover the whole scene', () => {
  const plan = buildDemoPlan();
  validateShots(plan.shots);
  assert.equal(plan.shots[0].start, 0);
  for (let i = 1; i < plan.shots.length; i++) {
    near(plan.shots[i].start, plan.shots[i - 1].end);
  }
  near(plan.shots.at(-1).end, plan.duration);
});

test('every shot produces finite camera values from start to end', () => {
  const plan = buildDemoPlan();
  const walk = distanceTrack(plan);
  for (let t = 0; t <= plan.duration; t += 0.05) {
    const d = walk.read(t);
    const p = plan.path.sample(d);
    const subject = { x: p.x, y: 1.7, z: p.z, yaw: p.yaw };
    const shot = findShot(plan.shots, t);
    const r = evaluateShot(shot, t, subject);
    for (const v of [...r.position, ...r.target, r.fov]) assert.ok(Number.isFinite(v), `NaN in ${shot.name} at ${t}`);
    assert.ok(r.fov > 5 && r.fov < 120);
    assert.ok(r.position[1] > 0.2, `camera below ground in ${shot.name} at ${t}`);
  }
});

test('localToWorld: forward (+z) at yaw 0 is +z, and yaw rotates it like the character model', () => {
  const f0 = localToWorld([0, 0, 1], 0);
  near(f0[0], 0);
  near(f0[2], 1);
  const f90 = localToWorld([0, 0, 1], Math.PI / 2); // facing +x
  near(f90[0], 1);
  near(f90[2], 0, 1e-9);
});

test('follow shot sits behind the subject', () => {
  const shot = { type: 'follow', start: 0, end: 1, offset: [0, 1, -5], lookAt: 'subject' };
  const subject = { x: 10, y: 1.7, z: 0, yaw: Math.PI / 2 }; // walking toward +x
  const { position } = evaluateShot(shot, 0.5, subject);
  assert.ok(position[0] < subject.x - 4.9, 'camera should be on the -x side, behind the walker');
});

test('invalid shot lists are rejected', () => {
  assert.throws(() => validateShots([]), /At least one/);
  assert.throws(() => validateShots([{ type: 'warp', start: 0, end: 1 }]), /unknown type/);
  assert.throws(() => validateShots([{ type: 'static', start: 2, end: 1, from: [0, 0, 0] }]), /end must be greater/);
});
