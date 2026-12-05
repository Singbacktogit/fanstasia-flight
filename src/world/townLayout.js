import { createRng } from '../random.js';

export function generateTownLayout(config) {
  const rng = createRng(config.seed);
  const t = config.town;
  const c = config.colors;
  const records = [];
  const ground = [];

  const polar = ([rMin, rMax]) => {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.range(rMin * rMin, rMax * rMax));
    return { x: Math.sin(a) * r, z: Math.cos(a) * r };
  };
  const isFree = (list, x, z, r) => list.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 >= (o.r + r) ** 2);
  const tryPlace = (list, ringRange, r, attempts = 40) => {
    for (let i = 0; i < attempts; i++) {
      const p = polar(ringRange);
      if (isFree(list, p.x, p.z, r)) {
        list.push({ x: p.x, z: p.z, r });
        return p;
      }
    }
    return null;
  };

  const towerTop = t.towerHeight + 24;
  ground.push({ x: 0, z: 0, r: 26 });
  records.push({
    kind: 'tower', x: 0, z: 0, rot: 0, scale: 1, height: t.towerHeight,
    collider: { x: 0, z: 0, r: 11, bottom: 0, top: towerTop },
  });

  for (let i = 0; i < t.houses; i++) {
    const width = rng.range(8, 12);
    const depth = rng.range(7, 10);
    const footprint = Math.hypot(width, depth) / 2;
    const p = tryPlace(ground, t.houseRing, footprint + t.minSpacing / 2);
    if (!p) continue;
    const wallHeight = rng.range(5, 8);
    const roofHeight = rng.range(4, 6.5);
    records.push({
      kind: 'house', x: p.x, z: p.z, rot: Math.atan2(-p.x, -p.z), scale: 1,
      width, depth, wallHeight, roofHeight,
      wallColor: rng.pick(c.wall), roofColor: rng.pick(c.roof), chimney: rng.next() < 0.5,
      collider: { x: p.x, z: p.z, r: footprint * 0.95, bottom: 0, top: wallHeight + roofHeight * 0.75 },
    });
  }

  for (let i = 0; i < t.trees; i++) {
    const scale = rng.range(0.8, 1.5);
    const p = tryPlace(ground, t.treeRing, 3 * scale, 20);
    if (!p) continue;
    records.push({
      kind: 'tree', x: p.x, z: p.z, rot: rng.range(0, Math.PI * 2), scale,
      style: rng.next() < 0.6 ? 'pine' : 'round', leafColor: rng.pick(c.leaf),
      collider: { x: p.x, z: p.z, r: 3.2 * scale, bottom: 0, top: 11 * scale },
    });
  }

  const perRing = Math.ceil(t.lanterns / t.lanternRings.length);
  t.lanternRings.forEach((radius, ringIndex) => {
    for (let i = 0; i < perRing; i++) {
      const a = (i / perRing) * Math.PI * 2 + ringIndex * 0.4;
      const x = Math.sin(a) * radius;
      const z = Math.cos(a) * radius;
      if (!isFree(ground, x, z, 1)) continue;
      ground.push({ x, z, r: 1 });
      records.push({ kind: 'lantern', x, z, rot: a, scale: 1, flicker: rng.range(0, 10), collider: null });
    }
  });

  for (let i = 0; i < t.crystals; i++) {
    const p = polar(t.crystalRing);
    records.push({
      kind: 'crystal', x: p.x, y: rng.range(...t.crystalHeight), z: p.z, rot: rng.range(0, Math.PI * 2),
      scale: rng.range(1, 2.2), color: rng.pick(c.crystal), phase: rng.range(0, 10), collider: null,
    });
  }

  const sky = [];
  for (let i = 0; i < t.islands; i++) {
    const scale = rng.range(1, 1.6);
    const radius = 14 * scale;
    const p = tryPlace(sky, t.islandRing, radius + 18);
    if (!p) continue;
    const y = rng.range(...t.islandHeight);
    records.push({
      kind: 'island', x: p.x, y, z: p.z, rot: rng.range(0, Math.PI * 2), scale,
      waterfall: rng.next() < 0.75, crystalColor: rng.pick(c.crystal), phase: rng.range(0, 10),
      collider: { x: p.x, z: p.z, r: radius * 0.92, bottom: y - 13 * scale, top: y + 1.5 * scale },
    });
  }

  return records;
}

export function collidersOf(layout) {
  return layout.flatMap((record) => (record.collider ? [record.collider] : []));
}
