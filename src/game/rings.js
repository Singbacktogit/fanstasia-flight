import { Vector3 } from 'three';
import { createRng } from '../random.js';
import { floorAt } from './flight.js';

export function createRings(config, colliders) {
  const r = config.rings;
  const rng = createRng(config.seed ^ 0x51ee7);
  const phase = rng.range(0, Math.PI * 2);
  const rings = [];

  for (let i = 0; i < r.count; i++) {
    const a = phase + (i / r.count) * Math.PI * 2;
    const radius = r.pathRadius + r.pathWobble * Math.sin(2 * a + rng.range(-0.3, 0.3));
    const x = Math.sin(a) * radius;
    const z = Math.cos(a) * radius;
    let y = r.baseHeight + r.heightWobble * Math.sin(3 * a) + rng.range(-5, 5);
    y = Math.max(y, floorAt(x, z, colliders, config.world.groundY, r.radius) + r.minClearance);
    y = clearOfFloatingRocks(x, y, z, colliders, r);

    const ahead = a + 0.05;
    const tx = Math.sin(ahead) * radius - x;
    const tz = Math.cos(ahead) * radius - z;
    rings.push({ position: new Vector3(x, y, z), collected: false, yaw: Math.atan2(tx, tz) });
  }
  return rings;
}

function clearOfFloatingRocks(x, y, z, colliders, r) {
  for (const col of colliders) {
    if (col.bottom <= 0) continue;
    const dx = x - col.x;
    const dz = z - col.z;
    const reach = col.r + r.radius;
    const overlapsY = y + r.radius > col.bottom - 4 && y - r.radius < col.top + 4;
    if (dx * dx + dz * dz < reach * reach && overlapsY) y = col.bottom - r.radius - 6;
  }
  return y;
}

export function collectRings(rings, position, pickupRadius) {
  const picked = [];
  const r2 = pickupRadius * pickupRadius;
  for (const ring of rings) {
    if (!ring.collected && ring.position.distanceToSquared(position) <= r2) {
      ring.collected = true;
      picked.push(ring);
    }
  }
  return picked;
}

export function ringCounts(rings) {
  let collected = 0;
  for (const ring of rings) if (ring.collected) collected++;
  return { collected, total: rings.length };
}

export function nearestOpenRing(rings, position) {
  let best = null;
  let bestD = Infinity;
  for (const ring of rings) {
    if (ring.collected) continue;
    const d = ring.position.distanceToSquared(position);
    if (d < bestD) {
      bestD = d;
      best = ring;
    }
  }
  return best;
}

export function resetRings(rings) {
  for (const ring of rings) ring.collected = false;
}
