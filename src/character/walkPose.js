// Pure math for the walk cycle (no Three.js), so it can be unit tested.
//
// Conventions (same as the character model): the character faces +z, its
// left side is +x. Limb pivots rotate about the x axis (swing) and z axis
// (sideways sway, used for waving).

import { lerp } from '../animation/easing.js';

export const WALK_DEFAULTS = {
  legSwing: 0.7, // max leg angle in radians
  armSwing: 0.6, // max arm angle in radians
  wavePitch: -2.6, // arm raised up and forward
};

/** Ground distance covered by one full walk cycle (two steps). */
export function strideLength(legLength, legSwing = WALK_DEFAULTS.legSwing) {
  return 4 * legLength * Math.sin(legSwing);
}

/** Walk-cycle phase (radians) after travelling `distance`, so feet match the ground speed. */
export function phaseAtDistance(distance, legLength, legSwing = WALK_DEFAULTS.legSwing) {
  return (distance / strideLength(legLength, legSwing)) * Math.PI * 2;
}

/**
 * @param phase  walk-cycle phase in radians
 * @param walk   0..1 walk blend weight (0 = standing idle)
 * @param wave   0..1 wave blend weight (right arm)
 * @param time   scene time in seconds (drives idle breathing and the wave wiggle)
 * @param legLength world-space leg length, used to keep the lowest foot on the ground
 */
export function computePose({
  phase = 0,
  walk = 0,
  wave = 0,
  time = 0,
  legLength = 1,
  legSwing = WALK_DEFAULTS.legSwing,
  armSwing = WALK_DEFAULTS.armSwing,
} = {}) {
  const swing = Math.sin(phase) * walk;
  const idle = Math.sin(time * 2) * 0.03 * (1 - walk);

  const legLeft = swing * legSwing;
  const legRight = -swing * legSwing;

  const armLeft = -swing * armSwing + idle;
  const armLeftZ = 0.06 + idle;

  const armRightWalk = swing * armSwing - idle;
  const armRight = lerp(armRightWalk, WALK_DEFAULTS.wavePitch, wave);
  const armRightZ = lerp(-0.06 - idle, -0.06 + Math.sin(time * 9) * 0.35, wave);

  // Rotating a leg about its hip lifts the foot. Lower the whole body by exactly
  // enough that the lower foot stays on the ground (no floating, no sinking).
  const hipDrop = legLength - legLength * Math.max(Math.cos(legLeft), Math.cos(legRight));

  return {
    legLeft,
    legRight,
    armLeft,
    armLeftZ,
    armRight,
    armRightZ,
    torsoYaw: swing * 0.1,
    hipDrop,
  };
}
