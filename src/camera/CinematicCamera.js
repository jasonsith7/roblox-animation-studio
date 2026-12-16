import * as THREE from 'three';
import { evaluateShot, findShot, validateShots } from './shots.js';

/**
 * Wraps a Three.js camera with two modes:
 *  - 'cinematic': follows the shot list (see shots.js), driven by timeline time.
 *  - 'free': mouse orbit camera. Left-drag orbits, right-drag (or shift+drag) pans, wheel zooms.
 */
export class CinematicCamera {
  constructor(camera, domElement, { shots, getSubject }) {
    validateShots(shots);
    this.camera = camera;
    this.dom = domElement;
    this.shots = shots;
    this.getSubject = getSubject;
    this.mode = 'cinematic';
    this.currentShot = shots[0];

    this.target = new THREE.Vector3();
    this._spherical = new THREE.Spherical();
    this._offset = new THREE.Vector3();
    this._drag = null;

    this.dom.style.touchAction = 'none';
    this.dom.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    this.dom.addEventListener('pointermove', (e) => this._onPointerMove(e));
    this.dom.addEventListener('pointerup', (e) => this._onPointerUp(e));
    this.dom.addEventListener('pointercancel', (e) => this._onPointerUp(e));
    this.dom.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
    this.dom.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Apply the shot active at time t. Does nothing in free mode. */
  update(t) {
    if (this.mode !== 'cinematic') return;
    const shot = findShot(this.shots, t);
    const { position, target, fov } = evaluateShot(shot, t, this.getSubject());
    this.currentShot = shot;
    this.camera.position.set(position[0], position[1], position[2]);
    this.target.set(target[0], target[1], target[2]);
    this.camera.lookAt(this.target);
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (mode === 'free') {
      this._offset.copy(this.camera.position).sub(this.target);
      this._spherical.setFromVector3(this._offset);
      this._spherical.makeSafe();
    }
  }

  toggleMode() {
    this.setMode(this.mode === 'cinematic' ? 'free' : 'cinematic');
    return this.mode;
  }

  _applyFree() {
    this._spherical.radius = Math.min(250, Math.max(1.5, this._spherical.radius));
    this._spherical.makeSafe();
    this._offset.setFromSpherical(this._spherical);
    this.camera.position.copy(this.target).add(this._offset);
    this.camera.lookAt(this.target);
  }

  _onPointerDown(e) {
    if (this.mode !== 'free') return;
    this._drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey };
    this.dom.setPointerCapture(e.pointerId);
  }

  _onPointerMove(e) {
    if (this.mode !== 'free' || !this._drag || e.pointerId !== this._drag.id) return;
    const dx = e.clientX - this._drag.x;
    const dy = e.clientY - this._drag.y;
    this._drag.x = e.clientX;
    this._drag.y = e.clientY;
    const height = this.dom.clientHeight || 1;
    if (this._drag.pan) {
      // Move the target in the camera's screen plane.
      const scale = (this._spherical.radius * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * 2) / height;
      const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 1);
      this.target.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale);
    } else {
      this._spherical.theta -= (dx / height) * Math.PI * 1.5;
      this._spherical.phi -= (dy / height) * Math.PI * 1.5;
    }
    this._applyFree();
  }

  _onPointerUp(e) {
    if (this._drag && e.pointerId === this._drag.id) {
      this.dom.releasePointerCapture?.(e.pointerId);
      this._drag = null;
    }
  }

  _onWheel(e) {
    if (this.mode !== 'free') return;
    e.preventDefault();
    this._spherical.radius *= Math.exp(e.deltaY * 0.001);
    this._applyFree();
  }
}
