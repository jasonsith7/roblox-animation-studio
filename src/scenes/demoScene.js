import { Timeline } from '../animation/Timeline.js';
import { RobloxCharacter } from '../character/RobloxCharacter.js';
import { phaseAtDistance } from '../character/walkPose.js';
import { buildDemoPlan } from './demoPlan.js';

const SUBJECT_HEIGHT = 1.7; // roughly chest height, used as the camera's focus point

/**
 * Wires the demo plan (see demoPlan.js) to real scene objects: the character is
 * added to `scene`, and a Timeline drives it. Call applyFrame(t) after every
 * timeline seek (Studio does this through timeline.onApply).
 */
export function createDemoScene({ scene, town }) {
  const plan = buildDemoPlan();
  const character = new RobloxCharacter();
  scene.add(character.root);

  const state = { distance: 0, walk: 0, wave: 0 };
  const timeline = new Timeline({ duration: plan.duration });
  timeline.addTrack({ name: 'distance', keys: plan.distanceKeys, apply: (v) => (state.distance = v) });
  timeline.addTrack({ name: 'walk', keys: plan.walkKeys, apply: (v) => (state.walk = v) });
  timeline.addTrack({ name: 'wave', keys: plan.waveKeys, apply: (v) => (state.wave = v) });

  function applyFrame(t) {
    const p = plan.path.sample(state.distance);
    character.setTransform(p.x, p.z, p.yaw);
    character.pose({
      phase: phaseAtDistance(state.distance, character.legLength),
      walk: state.walk,
      wave: state.wave,
      time: t,
    });
    town.update(t);
  }

  function getSubject() {
    const { position, rotation } = character.root;
    return { x: position.x, y: SUBJECT_HEIGHT, z: position.z, yaw: rotation.y };
  }

  return { plan, character, timeline, shots: plan.shots, duration: plan.duration, applyFrame, getSubject };
}
