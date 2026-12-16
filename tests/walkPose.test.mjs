import test from 'node:test';
import assert from 'node:assert/strict';
import { computePose, phaseAtDistance, strideLength, WALK_DEFAULTS } from '../src/character/walkPose.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} !~ ${b}`);
const LEG = 1.2;

test('the lower foot is always exactly on the ground and neither foot goes below it', () => {
  for (let phase = 0; phase < Math.PI * 4; phase += 0.05) {
    const p = computePose({ phase, walk: 1, legLength: LEG });
    const hip = LEG - p.hipDrop;
    const footL = hip - LEG * Math.cos(p.legLeft);
    const footR = hip - LEG * Math.cos(p.legRight);
    assert.ok(footL >= -1e-9 && footR >= -1e-9, `foot below ground at phase ${phase}`);
    near(Math.min(footL, footR), 0, 1e-9);
  }
});

test('legs and arms swing in opposition', () => {
  const p = computePose({ phase: Math.PI / 2, walk: 1, legLength: LEG });
  near(p.legLeft, -p.legRight);
  assert.ok(p.legLeft * p.armLeft < 0, 'left arm swings against the left leg');
  assert.ok(p.legLeft > 0 && p.legLeft <= WALK_DEFAULTS.legSwing + 1e-9);
});

test('walk weight 0 gives a standing pose with the body at full height', () => {
  const p = computePose({ phase: 1.3, walk: 0, time: 0, legLength: LEG });
  near(p.legLeft, 0);
  near(p.legRight, 0);
  near(p.hipDrop, 0);
});

test('wave raises the right arm and wiggles it sideways', () => {
  const none = computePose({ walk: 0, wave: 0, time: 0.3, legLength: LEG });
  const full = computePose({ walk: 0, wave: 1, time: 0.3, legLength: LEG });
  near(full.armRight, WALK_DEFAULTS.wavePitch);
  assert.ok(Math.abs(full.armRight) > Math.abs(none.armRight));
  const a = computePose({ wave: 1, time: 0.0, legLength: LEG }).armRightZ;
  const b = computePose({ wave: 1, time: 0.18, legLength: LEG }).armRightZ;
  assert.notEqual(a, b);
});

test('one stride of phase corresponds to exactly one stride of ground distance', () => {
  const stride = strideLength(LEG);
  near(phaseAtDistance(stride, LEG), Math.PI * 2);
  near(phaseAtDistance(stride / 2, LEG), Math.PI);
  assert.ok(stride > 0);
});
