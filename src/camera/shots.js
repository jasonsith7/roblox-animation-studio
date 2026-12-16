// Pure camera-shot math (no Three.js). A shot is a pure function of time and the
// subject's position, so cinematic playback is deterministic and renders
// identically in the browser preview and in the offline video pipeline.
//
// Shot types:
//   static  { from }                         fixed camera position
//   dolly   { from, to }                     straight-line move
//   follow  { offset }                       offset from the subject, in subject-local space
//   orbit   { radius, height, startAngle, endAngle }  circle around the subject (height is world y)
//
// Common fields: start, end (seconds), ease, fov (number or [from, to]),
// lookAt ('subject' or [x, y, z]), lookOffset ([x, y, z] in subject-local space).
//
// Subject-local space matches the character model: +z is forward, +x is the
// subject's left, +y is up.

import { clamp, getEasing, lerp } from '../animation/easing.js';

const SHOT_TYPES = new Set(['static', 'dolly', 'follow', 'orbit']);

/** Rotate a subject-local vector into world space by the subject's yaw. */
export function localToWorld(offset, yaw) {
  const [x, y, z] = offset;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [x * c + z * s, y, -x * s + z * c];
}

export function validateShots(shots) {
  if (!Array.isArray(shots) || shots.length === 0) throw new Error('At least one shot is required');
  shots.forEach((shot, i) => {
    if (!SHOT_TYPES.has(shot.type)) throw new Error(`Shot ${i}: unknown type "${shot.type}"`);
    if (!(shot.end > shot.start)) throw new Error(`Shot ${i}: end must be greater than start`);
    if (i > 0 && shot.start < shots[i - 1].start) throw new Error('Shots must be sorted by start time');
    getEasing(shot.ease);
  });
}

/** The active shot at time t: the last shot whose start is <= t (or the first shot). */
export function findShot(shots, t) {
  let found = shots[0];
  for (const shot of shots) {
    if (shot.start <= t) found = shot;
    else break;
  }
  return found;
}

/**
 * @param subject { x, y, z, yaw } the thing the camera is filming
 * @returns { position: [x,y,z], target: [x,y,z], fov }
 */
export function evaluateShot(shot, t, subject) {
  const u = clamp((t - shot.start) / (shot.end - shot.start), 0, 1);
  const e = getEasing(shot.ease)(u);
  const fov = Array.isArray(shot.fov) ? lerp(shot.fov[0], shot.fov[1], e) : (shot.fov ?? 50);
  const subjectPos = [subject.x, subject.y, subject.z];

  let position;
  switch (shot.type) {
    case 'static':
      position = shot.from.slice();
      break;
    case 'dolly':
      position = shot.from.map((v, i) => lerp(v, shot.to[i], e));
      break;
    case 'follow': {
      const o = localToWorld(shot.offset, subject.yaw);
      position = [subject.x + o[0], subject.y + o[1], subject.z + o[2]];
      break;
    }
    case 'orbit': {
      const a = lerp(shot.startAngle, shot.endAngle, e);
      position = [
        subject.x + Math.sin(a) * shot.radius,
        shot.height,
        subject.z + Math.cos(a) * shot.radius,
      ];
      break;
    }
    default:
      throw new Error(`Unknown shot type "${shot.type}"`);
  }

  let target;
  if (Array.isArray(shot.lookAt)) {
    target = shot.lookAt.slice();
  } else {
    const o = localToWorld(shot.lookOffset ?? [0, 0, 0], subject.yaw);
    target = [subjectPos[0] + o[0], subjectPos[1] + o[1], subjectPos[2] + o[2]];
  }

  return { position, target, fov };
}
