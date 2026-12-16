import * as THREE from 'three';
import { buildTown } from '../world/Town.js';
import { createDemoScene } from '../scenes/demoScene.js';
import { CinematicCamera } from '../camera/CinematicCamera.js';

const SKY = 0x9fd8ff;

/**
 * Owns the renderer, scene, lights, town, demo animation and camera rig.
 * The same class drives the interactive preview and the offline render
 * (see renderFrameAt()).
 */
export class Studio {
  constructor({ container, width, height, pixelRatio, preserveDrawingBuffer = false }) {
    this.container = container;
    this.width = width ?? container.clientWidth;
    this.height = height ?? container.clientHeight;
    this.onFrame = null; // optional per-frame callback for the UI

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer });
    this.renderer.setPixelRatio(pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height);
    this.renderer.shadowMap.enabled = true;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(SKY, 80, 200);

    this.camera = new THREE.PerspectiveCamera(50, this.width / this.height, 0.1, 500);

    this._addLights();

    this.town = buildTown();
    this.scene.add(this.town.group);

    this.demo = createDemoScene({ scene: this.scene, town: this.town });
    this.timeline = this.demo.timeline;
    this.duration = this.demo.duration;

    this.cameraRig = new CinematicCamera(this.camera, this.renderer.domElement, {
      shots: this.demo.shots,
      getSubject: this.demo.getSubject,
    });

    this.timeline.onApply = (t) => {
      this.demo.applyFrame(t);
      this.cameraRig.update(t);
    };
    this.timeline.seek(0, { silent: true });

    this._raf = null;
    this._last = 0;
  }

  _addLights() {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x88aa66, 1.1));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(40, 60, 25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const cam = sun.shadow.camera;
    cam.left = -55;
    cam.right = 55;
    cam.top = 55;
    cam.bottom = -55;
    cam.near = 1;
    cam.far = 160;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
  }

  seek(t, options) {
    this.timeline.seek(t, options);
  }

  play() {
    this.timeline.play();
  }

  pause() {
    this.timeline.pause();
  }

  toggle() {
    this.timeline.toggle();
  }

  restart() {
    this.timeline.restart();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Live preview loop (not used by the offline renderer). */
  start() {
    const tick = (now) => {
      const dt = Math.min(0.1, (now - (this._last || now)) / 1000);
      this._last = now;
      this.timeline.update(dt);
      this.render();
      if (this.onFrame) this.onFrame(this);
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  stop() {
    if (this._raf !== null) cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  /**
   * Deterministically render the scene at time t and return a PNG data URL.
   * Used by scripts/render.mjs.
   */
  renderFrameAt(t) {
    this.timeline.seek(t, { silent: true });
    this.render();
    return this.renderer.domElement.toDataURL('image/png');
  }
}
