import * as THREE from 'three';

// Layout (world units, y is up):
//   3x3 grid of 18x18 blocks centred at -24, 0, 24 on each axis.
//   Roads (6 wide) run along x = +-12 and z = +-12 between the blocks.
//   The centre block is a paved plaza with a fountain; the other 8 have 4 houses.

const BLOCK_CENTERS = [-24, 0, 24];
const ROAD_CENTERS = [-12, 12];
const ROAD_WIDTH = 6;
const ROAD_EXTENT = 130; // roads run off into the distance

const WALL_COLORS = [0xff6b6b, 0xffd93d, 0x6bcb77, 0x4d96ff, 0xff9ff3, 0xffa94d, 0x9b5de5, 0x00bbf9];
const ROOF_COLORS = [0xc0392b, 0x8e44ad, 0x2c3e50, 0xd35400, 0x16a085];
const LEAF_COLORS = [0x2ecc71, 0x27ae60, 0x58d68d, 0x82c91e];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds the low-poly town. Everything is seeded, so the same seed always
 * produces the same town.
 * @returns {{ group: THREE.Group, update: (t: number) => void }}
 */
export function buildTown({ seed = 1337 } = {}) {
  const rng = mulberry32(seed);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const range = (a, b) => a + (b - a) * rng();

  const group = new THREE.Group();
  group.name = 'Town';

  const materials = new Map();
  const material = (color, emissive = 0) => {
    const key = `${color}|${emissive}`;
    if (!materials.has(key)) {
      materials.set(
        key,
        new THREE.MeshStandardMaterial({
          color,
          emissive,
          flatShading: true,
          roughness: 0.85,
          metalness: 0,
        }),
      );
    }
    return materials.get(key);
  };

  const mesh = (geometry, mat, { cast = true, receive = true } = {}) => {
    const m = new THREE.Mesh(geometry, mat);
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
  };

  // ---- Ground and roads ----------------------------------------------------
  const ground = mesh(new THREE.PlaneGeometry(400, 400), material(0x7ed957), { cast: false });
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);

  const roadMat = material(0x4a4e57);
  const dashMat = material(0xffffff);
  const crossing = (along) => ROAD_CENTERS.some((c) => Math.abs(c - along) < ROAD_WIDTH / 2 + 1);

  for (const c of ROAD_CENTERS) {
    const horizontal = mesh(new THREE.PlaneGeometry(ROAD_EXTENT, ROAD_WIDTH), roadMat, { cast: false });
    horizontal.rotation.x = -Math.PI / 2;
    horizontal.position.set(0, 0.02, c);
    group.add(horizontal);

    const vertical = mesh(new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_EXTENT), roadMat, { cast: false });
    vertical.rotation.x = -Math.PI / 2;
    vertical.position.set(c, 0.021, 0);
    group.add(vertical);

    // Dashed centre lines, skipped inside intersections.
    for (let p = -ROAD_EXTENT / 2 + 2; p < ROAD_EXTENT / 2 - 2; p += 4) {
      if (crossing(p)) continue;
      const dashH = mesh(new THREE.BoxGeometry(2, 0.02, 0.25), dashMat, { cast: false });
      dashH.position.set(p, 0.04, c);
      group.add(dashH);
      const dashV = mesh(new THREE.BoxGeometry(0.25, 0.02, 2), dashMat, { cast: false });
      dashV.position.set(c, 0.04, p);
      group.add(dashV);
    }
  }

  // ---- Builders --------------------------------------------------------------
  const roofGeometry = new THREE.ConeGeometry(1, 1, 4);
  roofGeometry.rotateY(Math.PI / 4); // axis-aligned square base, side sqrt(2)

  function makeHouse({ w, d, h, wallColor, roofColor }) {
    const house = new THREE.Group();
    const body = mesh(new THREE.BoxGeometry(w, h, d), material(wallColor));
    body.position.y = h / 2;
    house.add(body);

    const roofH = range(2.2, 3.2);
    const roof = mesh(roofGeometry, material(roofColor));
    roof.scale.set((w * 1.15) / Math.SQRT2, roofH, (d * 1.15) / Math.SQRT2);
    roof.position.y = h + roofH / 2;
    house.add(roof);

    const door = mesh(new THREE.BoxGeometry(1.2, 2.2, 0.2), material(0x6d4c41));
    door.position.set(0, 1.1, d / 2 + 0.05);
    house.add(door);

    const windowMat = material(0xbfe9ff, 0x2a4a5c);
    const windowY = h > 5 ? h * 0.68 : h * 0.6;
    for (const x of [-w / 3, w / 3]) {
      const win = mesh(new THREE.BoxGeometry(1.1, 1.1, 0.15), windowMat, { cast: false });
      win.position.set(x, windowY, d / 2 + 0.04);
      house.add(win);
    }
    for (const side of [-1, 1]) {
      const win = mesh(new THREE.BoxGeometry(0.15, 1.1, 1.1), windowMat, { cast: false });
      win.position.set(side * (w / 2 + 0.04), windowY, 0);
      house.add(win);
    }

    const chimney = mesh(new THREE.BoxGeometry(0.8, 1.6, 0.8), material(0x8d6e63));
    chimney.position.set(w * 0.25, h + roofH * 0.7, -d * 0.2);
    house.add(chimney);
    return house;
  }

  function makeTree(scale = 1) {
    const tree = new THREE.Group();
    const trunk = mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.6, 6), material(0x8d5a2b));
    trunk.position.y = 0.8;
    tree.add(trunk);
    const leaf = material(pick(LEAF_COLORS));
    const lower = mesh(new THREE.ConeGeometry(1.0, 2.0, 6), leaf);
    lower.position.y = 2.4;
    tree.add(lower);
    const upper = mesh(new THREE.ConeGeometry(0.7, 1.6, 6), leaf);
    upper.position.y = 3.6;
    tree.add(upper);
    tree.scale.setScalar(scale);
    return tree;
  }

  function makeLamp() {
    const lamp = new THREE.Group();
    const pole = mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6), material(0x37474f));
    pole.position.y = 1.8;
    lamp.add(pole);
    const bulb = mesh(new THREE.IcosahedronGeometry(0.3, 0), material(0xfff3b0, 0xffe27a), { cast: false });
    bulb.position.y = 3.75;
    lamp.add(bulb);
    return lamp;
  }

  function makeFountain() {
    const fountain = new THREE.Group();
    const basin = mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.6, 10), material(0xb0bec5));
    basin.position.y = 0.3;
    fountain.add(basin);
    const water = mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.1, 10), material(0x4fc3f7, 0x0b3d5c), { cast: false });
    water.position.y = 0.58;
    fountain.add(water);
    const column = mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.8, 8), material(0xcfd8dc));
    column.position.y = 1.4;
    fountain.add(column);
    const top = mesh(new THREE.IcosahedronGeometry(0.6, 0), material(0x4fc3f7, 0x0b3d5c));
    top.position.y = 2.5;
    fountain.add(top);
    return fountain;
  }

  // ---- Blocks ----------------------------------------------------------------
  BLOCK_CENTERS.forEach((bx, ix) => {
    BLOCK_CENTERS.forEach((bz, iz) => {
      if (bx === 0 && bz === 0) {
        const plaza = mesh(new THREE.PlaneGeometry(18, 18), material(0xe8d9b5), { cast: false });
        plaza.rotation.x = -Math.PI / 2;
        plaza.position.set(0, 0.03, 0);
        group.add(plaza);
        const fountain = makeFountain();
        group.add(fountain);
        for (const [tx, tz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) {
          const tree = makeTree(range(0.9, 1.1));
          tree.position.set(tx, 0, tz);
          group.add(tree);
        }
        return;
      }

      // Four lots per block. Each house faces the nearest block edge (alternating axes).
      [-1, 1].forEach((sx, lx) => {
        [-1, 1].forEach((sz, lz) => {
          const faceAlongX = (ix + iz + lx + lz) % 2 === 0;
          const w = range(5, 7);
          const d = range(4.5, 5);
          const h = range(4, 6);
          const house = makeHouse({
            w,
            d,
            h,
            wallColor: pick(WALL_COLORS),
            roofColor: pick(ROOF_COLORS),
          });
          const lotX = bx + sx * 4.5;
          const lotZ = bz + sz * 4.5;
          // Shift toward the block interior so there is a front yard next to the road.
          if (faceAlongX) {
            house.position.set(lotX - sx * 0.4, 0, lotZ);
            house.rotation.y = Math.atan2(sx, 0);
          } else {
            house.position.set(lotX, 0, lotZ - sz * 0.4);
            house.rotation.y = Math.atan2(0, sz);
          }
          group.add(house);
        });
      });

      // Trees in the gaps between the houses (the cross-shaped space at the block centre).
      for (const [gx, gz] of [[6.5, 0], [-6.5, 0], [0, 6.5], [0, -6.5]]) {
        const tree = makeTree(range(0.9, 1.05));
        tree.position.set(bx + gx, 0, bz + gz);
        group.add(tree);
      }
    });
  });

  // ---- Lamps at every intersection corner ------------------------------------------
  for (const cx of ROAD_CENTERS) {
    for (const cz of ROAD_CENTERS) {
      for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const lamp = makeLamp();
        lamp.position.set(cx + dx * 3.6, 0, cz + dz * 3.6);
        group.add(lamp);
      }
    }
  }

  // Scattered trees outside the town, kept clear of the roads.
  for (let i = 0; i < 70; i++) {
    const x = range(-95, 95);
    const z = range(-95, 95);
    if (Math.abs(x) < 40 && Math.abs(z) < 40) continue;
    if (ROAD_CENTERS.some((c) => Math.abs(x - c) < 6 || Math.abs(z - c) < 6)) continue;
    const tree = makeTree(range(1, 1.8));
    tree.position.set(x, 0, z);
    group.add(tree);
  }

  // ---- Clouds (drift as a pure function of time) ---------------------------------
  const clouds = [];
  const cloudMat = material(0xffffff, 0x555555);
  for (let i = 0; i < 7; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const puff = mesh(new THREE.IcosahedronGeometry(range(3, 5), 0), cloudMat, { cast: false, receive: false });
      puff.position.set(p * 4 - puffs * 2, range(-0.8, 0.8), range(-1.5, 1.5));
      puff.scale.y = 0.65;
      cloud.add(puff);
    }
    const baseX = range(-90, 90);
    cloud.position.set(baseX, range(28, 38), range(-80, 80));
    clouds.push({ cloud, baseX, speed: range(0.6, 1.4) });
    group.add(cloud);
  }

  function update(t) {
    const span = 200;
    for (const { cloud, baseX, speed } of clouds) {
      const x = baseX + t * speed;
      cloud.position.x = ((((x + span / 2) % span) + span) % span) - span / 2;
    }
  }
  update(0);

  return { group, update };
}
