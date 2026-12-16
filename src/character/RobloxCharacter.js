import * as THREE from 'three';
import { computePose } from './walkPose.js';

const DEFAULT_COLORS = {
  skin: 0xf5cd30,
  torso: 0x0d69ac,
  arms: 0xf5cd30,
  legs: 0x4b974b,
  cap: 0xc4281c,
};

/**
 * A procedural, blocky "R6-style" character built entirely from boxes.
 * Proportions are expressed in studs and multiplied by `scale`
 * (torso 2x2x1, arms and legs 1x2x1, head ~1.2 cube).
 *
 * Model space: +z is forward, +x is the character's left, +y is up. The origin
 * is on the ground between the feet.
 */
export class RobloxCharacter {
  constructor({ scale = 0.6, colors = {} } = {}) {
    const c = { ...DEFAULT_COLORS, ...colors };
    const s = scale;
    this.scale = s;
    this.legLength = 2 * s;

    this.root = new THREE.Group();
    this.root.name = 'RobloxCharacter';
    this.body = new THREE.Group(); // lowered slightly while walking so feet stay planted
    this.upper = new THREE.Group(); // torso, head and arms; twists a little with each step
    this.root.add(this.body);
    this.body.add(this.upper);

    const solid = (color) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.75 });
    const box = (w, h, d, material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w * s, h * s, d * s), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    // Torso
    const torso = box(2, 2, 1, solid(c.torso));
    torso.position.set(0, 3 * s, 0);
    this.upper.add(torso);

    // Head: BoxGeometry material order is +x, -x, +y, -y, +z, -z, so index 4 is the front.
    const skin = solid(c.skin);
    const faceMaterial = new THREE.MeshStandardMaterial({
      map: createFaceTexture(),
      flatShading: true,
      roughness: 0.75,
    });
    const head = box(1.2, 1.2, 1.2, [skin, skin, skin, skin, faceMaterial, skin]);
    head.position.set(0, 4.6 * s, 0);
    this.head = head;
    this.upper.add(head);

    // Cap
    const cap = box(1.3, 0.3, 1.3, solid(c.cap));
    cap.position.set(0, 5.35 * s, 0);
    this.upper.add(cap);

    // Arms pivot at the shoulder; the left arm is on +x.
    this.armLeft = this._limb(box(1, 2, 1, solid(c.arms)), 1.5 * s, 3.8 * s, -0.8 * s);
    this.armRight = this._limb(box(1, 2, 1, solid(c.arms)), -1.5 * s, 3.8 * s, -0.8 * s);
    this.upper.add(this.armLeft, this.armRight);

    // Legs pivot at the hip.
    this.legLeft = this._limb(box(0.98, 2, 0.98, solid(c.legs)), 0.5 * s, 2 * s, -1 * s);
    this.legRight = this._limb(box(0.98, 2, 0.98, solid(c.legs)), -0.5 * s, 2 * s, -1 * s);
    this.body.add(this.legLeft, this.legRight);

    this.pose({});
  }

  _limb(mesh, x, pivotY, meshOffsetY) {
    const pivot = new THREE.Group();
    pivot.position.set(x, pivotY, 0);
    mesh.position.set(0, meshOffsetY, 0);
    pivot.add(mesh);
    return pivot;
  }

  /** Place the character on the ground facing `yaw` (radians about +y; yaw 0 faces +z). */
  setTransform(x, z, yaw) {
    this.root.position.set(x, 0, z);
    this.root.rotation.y = yaw;
  }

  /** Apply a walk / wave pose. See computePose() for the parameters. */
  pose({ phase = 0, walk = 0, wave = 0, time = 0 }) {
    const p = computePose({ phase, walk, wave, time, legLength: this.legLength });
    this.legLeft.rotation.x = p.legLeft;
    this.legRight.rotation.x = p.legRight;
    this.armLeft.rotation.set(p.armLeft, 0, p.armLeftZ);
    this.armRight.rotation.set(p.armRight, 0, p.armRightZ);
    this.upper.rotation.y = p.torsoYaw;
    this.body.position.y = -p.hipDrop;
  }
}

function createFaceTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f5cd30';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#1b2a34';
  for (const x of [90, 166]) {
    ctx.beginPath();
    ctx.ellipse(x, 104, 13, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#1b2a34';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(128, 142, 52, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
