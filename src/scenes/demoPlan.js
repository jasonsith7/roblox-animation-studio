// The demo scene as plain data (no Three.js): walking path, keyframes and camera
// shots. Keeping this separate from the rendering code makes it unit-testable.

import { Path2D } from '../animation/Path.js';
import { validateShots } from '../camera/shots.js';

export const WALK_SPEED = 3.4; // world units per second while cruising

// Waypoints (x, z) along the road centre lines of the town. The extra points
// near (12, 12) round the corner so the character turns instead of pivoting.
export const PATH_POINTS = [
  [-30, 12],
  [-10, 12],
  [8, 12],
  [11, 11],
  [12, 8],
  [12, 0],
  [12, -6],
];

export function buildDemoPlan() {
  const path = new Path2D(PATH_POINTS);
  const L = path.length;

  const start = 0.6; // idle before walking
  const ramp = 1.0; // seconds to accelerate / decelerate
  const rampDist = (WALK_SPEED * ramp) / 2; // easeIn/easeOut quadratic cover half of speed * time
  const cruise = (L - WALK_SPEED * ramp) / WALK_SPEED;
  if (!(cruise > 0)) throw new Error('Demo path is too short for the configured walk speed');

  const t1 = start + ramp; // reached full speed
  const t2 = t1 + cruise; // starts slowing
  const t3 = t2 + ramp; // arrived
  const waveStart = t3 + 0.3;
  const duration = t3 + 4.5;

  // Quadratic ease-in / ease-out ends exactly at cruise speed, so there is no jerk.
  const distanceKeys = [
    { t: 0, v: 0 },
    { t: start, v: 0, ease: 'easeIn' },
    { t: t1, v: rampDist },
    { t: t2, v: L - rampDist, ease: 'easeOut' },
    { t: t3, v: L },
  ];
  const walkKeys = [
    { t: 0, v: 0 },
    { t: start, v: 0 },
    { t: t1, v: 1 },
    { t: t2, v: 1 },
    { t: t3, v: 0 },
  ];
  const waveKeys = [
    { t: 0, v: 0 },
    { t: waveStart, v: 0, ease: 'easeInOut' },
    { t: waveStart + 0.6, v: 1 },
    { t: duration - 0.8, v: 1, ease: 'easeInOut' },
    { t: duration, v: 0 },
  ];

  const shots = [
    {
      name: 'Establishing dolly',
      type: 'dolly',
      start: 0,
      end: 4,
      from: [-44, 8, 30],
      to: [-37, 4.5, 22],
      lookOffset: [0, 0, 0],
      fov: [52, 44],
      ease: 'easeInOut',
    },
    {
      name: 'Follow',
      type: 'follow',
      start: 4,
      end: 9,
      offset: [1.2, 0.9, -6.5],
      lookOffset: [0, 0.2, 0],
      fov: 58,
    },
    {
      name: 'Orbit',
      type: 'orbit',
      start: 9,
      end: 14.5,
      radius: 3.2,
      height: 2.2,
      startAngle: -Math.PI / 2,
      endAngle: -Math.PI / 2 + Math.PI * 1.6,
      lookOffset: [0, 0, 0],
      fov: 55,
      ease: 'easeInOut',
    },
    {
      name: 'Head-on approach',
      type: 'dolly',
      start: 14.5,
      end: t3,
      from: [10, 0.9, -17],
      to: [11.2, 1.3, -12.5],
      lookOffset: [0, 0.2, 0],
      fov: [60, 48],
      ease: 'easeOut',
    },
    {
      name: 'Wave close-up',
      type: 'dolly',
      start: t3,
      end: duration,
      from: [12, 2.0, -12.8],
      to: [12, 1.9, -10.2],
      lookOffset: [0, 0.6, 0],
      fov: [38, 32],
      ease: 'easeInOut',
    },
  ];
  validateShots(shots);

  return {
    path,
    duration,
    distanceKeys,
    walkKeys,
    waveKeys,
    shots,
    times: { start, t1, t2, t3, waveStart },
  };
}
