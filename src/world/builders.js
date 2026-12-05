import * as THREE from 'three/webgpu';
import { CONFIG } from '../config.js';

const C = CONFIG.colors;
const materialCache = new Map();

function createToonRamp(bands) {
  const ramp = new THREE.DataTexture(new Uint8Array(bands), bands.length, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

export const toonRamp = createToonRamp(CONFIG.render.toonBands);

export function material(color, { emissive = 0, intensity = 0, opacity = 1, flat = true } = {}) {
  const key = `${color}|${emissive}|${intensity}|${opacity}|${flat}`;
  if (!materialCache.has(key)) {
    const mat = new THREE.MeshToonNodeMaterial({
      color,
      emissive,
      emissiveIntensity: intensity,
      gradientMap: toonRamp,
      transparent: opacity < 1,
      opacity,
      depthWrite: opacity >= 1,
    });
    mat.flatShading = flat;
    materialCache.set(key, mat);
  }
  return materialCache.get(key);
}

function gableGeometry() {
  const A = [-0.5, 0, -0.5], B = [0.5, 0, -0.5], Cc = [0.5, 0, 0.5], D = [-0.5, 0, 0.5];
  const E = [-0.5, 1, 0], F = [0.5, 1, 0];
  const tris = [A, E, F, A, F, B, D, Cc, F, D, F, E, A, D, E, B, F, Cc];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  gable: gableGeometry(),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 10),
  taper: new THREE.CylinderGeometry(0.85, 1, 1, 12),
  cone: new THREE.ConeGeometry(1, 1, 8),
  pine: new THREE.ConeGeometry(1, 1, 7),
  blob: new THREE.IcosahedronGeometry(1, 0),
  octa: new THREE.OctahedronGeometry(1, 0),
  rock: new THREE.ConeGeometry(1, 1, 7).rotateX(Math.PI),
  disc: new THREE.CylinderGeometry(1, 0.92, 1, 14),
  torus: new THREE.TorusGeometry(1, 0.08, 6, 24),
  sphere: new THREE.SphereGeometry(1, 12, 8),
};

function mesh(geometry, mat, [x, y, z] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1]) {
  const m = new THREE.Mesh(geometry, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
}

function house(rec) {
  const g = new THREE.Group();
  const { width: w, depth: d, wallHeight: h, roofHeight: rh } = rec;
  const glow = material(0xffd58a, { emissive: C.lanternGlow, intensity: 1.4 });
  g.add(mesh(GEO.box, material(rec.wallColor), [0, h / 2, 0], [w, h, d]));
  g.add(mesh(GEO.box, material(C.timber), [0, h - 0.2, 0], [w + 0.2, 0.4, d + 0.2]));
  g.add(mesh(GEO.gable, material(rec.roofColor), [0, h, 0], [w * 1.12, rh, d * 1.18]));
  g.add(mesh(GEO.box, material(C.timber), [0, 1.3, d / 2 + 0.05], [1.5, 2.6, 0.2]));
  for (const side of [-1, 1]) {
    g.add(mesh(GEO.box, glow, [side * w * 0.28, h * 0.55, d / 2 + 0.05], [1.2, 1.2, 0.15]));
    g.add(mesh(GEO.box, glow, [side * (w / 2 + 0.05), h * 0.55, 0], [0.15, 1.2, 1.2]));
  }
  if (rec.chimney) {
    g.add(mesh(GEO.box, material(C.cobbleDark), [w * 0.25, h + rh * 0.6, -d * 0.2], [1.2, rh, 1.2]));
  }
  return g;
}

function tower(rec) {
  const g = new THREE.Group();
  const h = rec.height;
  const stone = material(C.towerStone);
  g.add(mesh(GEO.taper, stone, [0, h / 2, 0], [9, h, 9]));
  g.add(mesh(GEO.cylinder, material(C.cobbleDark), [0, 1, 0], [12, 2, 12]));
  for (const y of [h * 0.35, h * 0.7, h]) {
    g.add(mesh(GEO.cylinder, material(C.jadeDark), [0, y, 0], [9.6, 1.2, 9.6]));
  }
  g.add(mesh(GEO.cone, material(C.towerRoof), [0, h + 11, 0], [12, 22, 12]));
  const windowMat = material(C.jadeGlow, { emissive: C.jadeGlow, intensity: 2.2 });
  for (let i = 0; i < 14; i++) {
    const a = i * 1.1;
    const y = 6 + (i / 14) * (h - 10);
    const w = mesh(GEO.box, windowMat, [Math.sin(a) * 8.6, y, Math.cos(a) * 8.6], [1.4, 2.4, 1.4]);
    w.rotation.y = a;
    g.add(w);
  }
  const orb = mesh(GEO.sphere, material(C.jadeGlow, { emissive: C.jadeGlow, intensity: 3 }), [0, h + 28, 0], [3, 3, 3]);
  const halo = mesh(GEO.torus, material(C.jadeGlow, { emissive: C.jade, intensity: 2.5 }), [0, h + 28, 0], [6, 6, 6]);
  g.add(orb, halo);
  g.userData.animate = (t) => {
    orb.position.y = h + 28 + Math.sin(t * 1.3) * 1.2;
    halo.position.y = orb.position.y;
    halo.rotation.x = t * 0.7;
    halo.rotation.y = t * 0.4;
  };
  return g;
}

function tree(rec) {
  const g = new THREE.Group();
  const leaf = material(rec.leafColor);
  g.add(mesh(GEO.cylinder, material(C.trunk), [0, 2, 0], [0.5, 4, 0.5]));
  const canopy = {
    pine: () => [
      mesh(GEO.pine, leaf, [0, 5.5, 0], [3.2, 5, 3.2]),
      mesh(GEO.pine, leaf, [0, 8.5, 0], [2.3, 4, 2.3]),
    ],
    round: () => [
      mesh(GEO.blob, leaf, [0, 6.5, 0], [3.4, 3.2, 3.4]),
      mesh(GEO.blob, leaf, [1.2, 8, 0.6], [2, 2, 2]),
    ],
  };
  g.add(...canopy[rec.style]());
  return g;
}

function lantern(rec) {
  const g = new THREE.Group();
  g.add(mesh(GEO.cylinder, material(0x2b2a33), [0, 2.4, 0], [0.18, 4.8, 0.18]));
  g.add(mesh(GEO.box, material(0x2b2a33), [0, 4.9, 0], [1.1, 0.2, 1.1]));
  const lamp = mesh(GEO.octa, material(C.lanternGlow, { emissive: C.lanternGlow, intensity: 3.2 }), [0, 5.6, 0], [0.6, 0.85, 0.6]);
  g.add(lamp);
  g.userData.animate = (t) => {
    const f = 0.92 + 0.08 * Math.sin(t * 9 + rec.flicker) * Math.sin(t * 3.7 + rec.flicker * 2);
    lamp.scale.set(0.6 * f, 0.85 * f, 0.6 * f);
  };
  return g;
}

function crystal(rec) {
  const g = new THREE.Group();
  const mat = material(rec.color, { emissive: rec.color, intensity: 2.4, opacity: 0.9 });
  const core = mesh(GEO.octa, mat, [0, 0, 0], [1, 2.2, 1]);
  const ring = mesh(GEO.torus, material(rec.color, { emissive: rec.color, intensity: 1.6 }), [0, 0, 0], [2, 2, 2]);
  ring.rotation.x = Math.PI / 2;
  g.add(core, ring);
  g.userData.animate = (t) => {
    core.rotation.y = t * 0.8 + rec.phase;
    ring.rotation.z = -t * 0.5;
    g.position.y = rec.y + Math.sin(t * 0.9 + rec.phase) * 1.5;
  };
  return g;
}

function island(rec) {
  const g = new THREE.Group();
  g.add(mesh(GEO.rock, material(C.islandRock), [0, -6.5, 0], [14, 13, 14]));
  g.add(mesh(GEO.disc, material(C.islandGrass), [0, 0.5, 0], [14.2, 1.4, 14.2]));
  g.add(mesh(GEO.pine, material(C.leaf[0]), [-5, 4, 3], [2.4, 6, 2.4]));
  g.add(mesh(GEO.blob, material(C.leaf[1]), [4, 3, -4], [2.6, 2.4, 2.6]));
  const glow = material(rec.crystalColor, { emissive: rec.crystalColor, intensity: 2.6, opacity: 0.9 });
  for (const [x, z, s, tilt] of [[2, 4, 1.4, 0.2], [3.2, 5, 0.9, -0.4], [1, 5.6, 0.7, 0.5]]) {
    const shard = mesh(GEO.octa, glow, [x, 1.2 + s * 1.5, z], [s * 0.7, s * 2.2, s * 0.7]);
    shard.rotation.z = tilt;
    g.add(shard);
  }
  let fall = null;
  if (rec.waterfall) {
    const water = material(C.water, { emissive: C.water, intensity: 0.6, opacity: 0.55 });
    fall = mesh(GEO.box, water, [0, -12, 13.4], [3.2, 26, 0.5]);
    g.add(fall, mesh(GEO.box, water, [0, 1.25, 9], [3.2, 0.2, 9]));
    g.add(mesh(GEO.sphere, material(0xffffff, { emissive: C.water, intensity: 0.8, opacity: 0.35 }), [0, -25, 13.4], [3.2, 1.6, 2]));
  }
  g.userData.animate = (t) => {
    g.position.y = rec.y + Math.sin(t * 0.5 + rec.phase) * 0.8;
    if (fall) fall.scale.x = 3.2 + Math.sin(t * 6 + rec.phase) * 0.25;
  };
  return g;
}

export const builders = { house, tower, tree, lantern, crystal, island };

// The builders produce a scene graph that is never rendered. Every mesh in it
// becomes one instance of the InstancedMesh for its (geometry, material) pair,
// so the town costs one draw call per pair instead of one per mesh.
export function buildTown(layout) {
  const objects = layout.map((rec) => {
    const obj = builders[rec.kind](rec);
    obj.position.set(rec.x, rec.y ?? 0, rec.z);
    obj.rotation.y = rec.rot;
    obj.scale.setScalar(rec.scale);
    obj.updateMatrixWorld(true);
    return obj;
  });

  const batches = new Map();
  for (const obj of objects) {
    obj.traverse((m) => {
      if (!m.isMesh) return;
      const key = `${m.geometry.uuid}|${m.material.uuid}`;
      if (!batches.has(key)) batches.set(key, { geometry: m.geometry, material: m.material, members: [] });
      batches.get(key).members.push({ mesh: m, animated: Boolean(obj.userData.animate) });
    });
  }

  const group = new THREE.Group();
  const live = [];
  for (const { geometry, material: mat, members } of batches.values()) {
    const instanced = new THREE.InstancedMesh(geometry, mat, members.length);
    members.forEach(({ mesh: m, animated }, i) => {
      instanced.setMatrixAt(i, m.matrixWorld);
      if (animated) live.push({ instanced, index: i, mesh: m });
    });
    instanced.computeBoundingSphere();
    instanced.frustumCulled = !members.some((m) => m.animated);
    instanced.castShadow = instanced.receiveShadow = true;
    group.add(instanced);
  }

  const animatedObjects = objects.filter((obj) => obj.userData.animate);
  const dirty = new Set(live.map((l) => l.instanced));
  return {
    group,
    batchCount: batches.size,
    meshCount: objects.reduce((n, obj) => { obj.traverse((m) => { if (m.isMesh) n++; }); return n; }, 0),
    update(t) {
      for (const obj of animatedObjects) {
        obj.userData.animate(t);
        obj.updateMatrixWorld(true);
      }
      for (const { instanced, index, mesh: m } of live) instanced.setMatrixAt(index, m.matrixWorld);
      for (const instanced of dirty) instanced.instanceMatrix.needsUpdate = true;
    },
  };
}
