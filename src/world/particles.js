import * as THREE from 'three/webgpu';
import { createRng } from '../random.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

function glowMesh(count, geometry) {
  const mesh = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    count,
  );
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

const wrap = (v, center, size) => center + ((((v - center + size / 2) % size) + size) % size) - size / 2;

export function createSparkles(config) {
  const p = config.particles;
  const rng = createRng(config.seed ^ 0xabc);
  const count = p.sparkleCount;
  const mesh = glowMesh(count, new THREE.OctahedronGeometry(0.22, 0));
  const base = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const [yMin, yMax] = p.sparkleHeight;
  for (let i = 0; i < count; i++) {
    base[i * 3] = rng.range(-p.sparkleArea, p.sparkleArea);
    base[i * 3 + 1] = rng.range(yMin, yMax);
    base[i * 3 + 2] = rng.range(-p.sparkleArea, p.sparkleArea);
    phase[i] = rng.range(0, 100);
    mesh.setColorAt(i, _c.setHex(rng.pick(config.colors.sparkle)).multiplyScalar(2.2));
  }
  const box = p.sparkleArea / 1.6;

  return {
    mesh,
    update(t, dt, center) {
      for (let i = 0; i < count; i++) {
        base[i * 3 + 1] += p.sparkleRise * dt;
        if (base[i * 3 + 1] > yMax) base[i * 3 + 1] = yMin;
        _v.set(
          wrap(base[i * 3] + Math.sin(t * 0.3 + phase[i]) * 2, center.x, box * 2),
          base[i * 3 + 1],
          wrap(base[i * 3 + 2], center.z, box * 2),
        );
        const twinkle = 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.3 + phase[i]));
        _m.compose(_v, _q, _s.setScalar(twinkle));
        mesh.setMatrixAt(i, _m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export function createTrail(config) {
  const p = config.particles;
  const rng = createRng(config.seed ^ 0x7a1);
  const count = p.trailCount + p.burstCount * 3;
  const mesh = glowMesh(count, new THREE.OctahedronGeometry(0.11, 0));
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const maxLife = new Float32Array(count).fill(1);
  const size = new Float32Array(count).fill(1);
  let cursor = 0;
  let carry = 0;

  const spawn = (origin, spread, lifetime, colorHex, scale, intensity) => {
    const i = cursor;
    cursor = (cursor + 1) % count;
    pos[i * 3] = origin.x;
    pos[i * 3 + 1] = origin.y;
    pos[i * 3 + 2] = origin.z;
    vel[i * 3] = rng.range(-spread, spread);
    vel[i * 3 + 1] = rng.range(-spread, spread) + 0.4;
    vel[i * 3 + 2] = rng.range(-spread, spread);
    life[i] = maxLife[i] = lifetime * rng.range(0.7, 1.2);
    size[i] = scale;
    mesh.setColorAt(i, _c.setHex(colorHex).multiplyScalar(intensity));
  };

  for (let i = 0; i < count; i++) {
    mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    mesh.setColorAt(i, _c.setHex(config.colors.jadeGlow));
  }

  return {
    mesh,
    emit(origin, dt, boosting) {
      carry += p.trailRate * (boosting ? 2.2 : 1) * dt;
      while (carry >= 1) {
        carry -= 1;
        spawn(origin, 0.6, p.trailLife, rng.pick(config.colors.sparkle), 1, p.trailIntensity);
      }
    },
    burst(origin) {
      for (let k = 0; k < p.burstCount; k++) spawn(origin, 9, 1.2, rng.pick([config.colors.ring, config.colors.jadeGlow]), 2.2, p.burstIntensity);
    },
    clear() {
      life.fill(0);
    },
    update(dt) {
      for (let i = 0; i < count; i++) {
        if (life[i] <= 0) {
          _m.makeScale(0, 0, 0);
        } else {
          life[i] -= dt;
          pos[i * 3] += vel[i * 3] * dt;
          pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
          pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
          const k = Math.max(0, life[i] / maxLife[i]);
          _m.compose(_v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), _q, _s.setScalar((0.3 + 1.2 * k) * size[i]));
        }
        mesh.setMatrixAt(i, _m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
