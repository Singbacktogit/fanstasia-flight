import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { createGameState, TRANSITIONS } from '../src/game/state.js';
import { createFlightState, step, floorAt } from '../src/game/flight.js';
import { createRings, collectRings, ringCounts, nearestOpenRing } from '../src/game/rings.js';
import { generateTownLayout, collidersOf } from '../src/world/townLayout.js';
import { buildTown } from '../src/world/builders.js';

const results = [];
const check = (name, fn) => {
  fn();
  results.push(name);
  console.log(`ok  ${name}`);
};
const NO_INPUT = { pitch: 0, yaw: 0, throttle: 0, boost: false };
const DT = 1 / 60;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

check('state machine follows its table', () => {
  const m = createGameState();
  const seen = [];
  m.subscribe(({ phase, event }) => seen.push(`${event}->${phase}`));
  assert.equal(m.send('pause'), false);
  assert.equal(m.phase, 'title');
  for (const e of ['start', 'pause', 'resume', 'finish', 'restart', 'pause', 'quit']) assert.ok(m.send(e), e);
  assert.equal(m.phase, 'title');
  assert.deepEqual(seen, ['start->playing', 'pause->paused', 'resume->playing', 'finish->finished', 'restart->playing', 'pause->paused', 'quit->title']);
  assert.deepEqual(Object.keys(TRANSITIONS).sort(), ['finished', 'paused', 'playing', 'title']);
});

const layout = generateTownLayout(CONFIG);
const colliders = collidersOf(layout);

check('town layout is deterministic and has every kind', () => {
  assert.equal(JSON.stringify(generateTownLayout(CONFIG)), JSON.stringify(layout));
  const counts = {};
  for (const r of layout) counts[r.kind] = (counts[r.kind] ?? 0) + 1;
  console.log('    kinds', counts);
  for (const kind of ['house', 'tower', 'tree', 'crystal', 'island', 'lantern']) assert.ok(counts[kind] > 0, kind);
  for (const r of layout) assert.ok(Math.abs(r.x) < CONFIG.world.half && Math.abs(r.z) < CONFIG.world.half, `${r.kind} in bounds`);
});

check('auto-levels with no input', () => {
  const s = createFlightState(CONFIG);
  Object.assign(s, { pitch: 0.8, roll: -0.7 });
  for (let i = 0; i < 60 * 4; i++) step(s, NO_INPUT, DT, CONFIG, colliders);
  assert.ok(Math.abs(s.pitch) < 0.02 && Math.abs(s.roll) < 0.02, `pitch ${s.pitch} roll ${s.roll}`);
});

check('D banks right and turns right; always moves forward', () => {
  const s = createFlightState(CONFIG);
  const z0 = s.position.z;
  for (let i = 0; i < 30; i++) step(s, { ...NO_INPUT, yaw: 1 }, DT, CONFIG, colliders);
  assert.ok(s.roll < -0.3, `roll ${s.roll}`);
  assert.ok(s.yaw < 0, `yaw ${s.yaw}`);
  assert.ok(s.position.z < z0, 'moved forward (-Z)');
  assert.ok(s.speed >= CONFIG.flight.minSpeed);
});

check('throttle and boost change speed; boost drains and regenerates', () => {
  const s = createFlightState(CONFIG);
  for (let i = 0; i < 60 * 5; i++) step(s, { ...NO_INPUT, throttle: -1 }, DT, CONFIG, colliders);
  assert.ok(Math.abs(s.speed - CONFIG.flight.minSpeed) < 1, `slow ${s.speed}`);
  for (let i = 0; i < 60 * 1.5; i++) step(s, { ...NO_INPUT, boost: true }, DT, CONFIG, colliders);
  assert.ok(s.speed > CONFIG.flight.maxSpeed, `boost ${s.speed}`);
  assert.ok(s.boostEnergy < 0.6, `drained ${s.boostEnergy}`);
  for (let i = 0; i < 60 * 5; i++) step(s, { ...NO_INPUT, boost: true }, DT, CONFIG, colliders);
  assert.equal(s.boostEnergy, 0);
  assert.ok(s.speed <= CONFIG.flight.cruiseSpeed + 1, `no boost when empty ${s.speed}`);
  const before = s.boostEnergy;
  for (let i = 0; i < 60; i++) step(s, NO_INPUT, DT, CONFIG, colliders);
  assert.ok(s.boostEnergy > before);
});

check('never goes below ground or inside a building', () => {
  for (const yaw of [0, 1, 2, 3, 4, 5]) {
    const s = createFlightState(CONFIG);
    s.position.set(0, 30, 0).add({ x: Math.sin(yaw) * 150, y: 0, z: Math.cos(yaw) * 150 });
    s.yaw = yaw;
    for (let i = 0; i < 60 * 30; i++) {
      step(s, { ...NO_INPUT, pitch: -1, yaw: i % 400 < 200 ? 0.4 : -0.4 }, DT, CONFIG, colliders);
      const p = s.position;
      assert.ok(p.y >= CONFIG.world.groundY + CONFIG.flight.clearance - 1e-9, `ground ${p.y}`);
      for (const c of colliders) {
        const inside = Math.hypot(p.x - c.x, p.z - c.z) < c.r - 0.01 && p.y < c.top - 0.01 && p.y > c.bottom + 0.01;
        assert.ok(!inside, `inside collider at ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`);
      }
    }
  }
});

check('soft boundary turns the player back', () => {
  const s = createFlightState(CONFIG);
  s.position.set(0, 60, 0);
  s.yaw = Math.PI / 2;
  let maxAbs = 0;
  for (let i = 0; i < 60 * 60; i++) {
    step(s, NO_INPUT, DT, CONFIG, colliders);
    maxAbs = Math.max(maxAbs, Math.abs(s.position.x), Math.abs(s.position.z));
  }
  console.log(`    furthest reach ${maxAbs.toFixed(1)} (half ${CONFIG.world.half}, hard ${CONFIG.world.hardLimit})`);
  assert.ok(maxAbs < CONFIG.world.half + 20, `escaped to ${maxAbs}`);
});

const rings = createRings(CONFIG, colliders);

check('rings are clear of buildings and islands', () => {
  assert.equal(rings.length, CONFIG.rings.count);
  for (const r of rings) {
    const p = r.position;
    assert.ok(p.y - CONFIG.rings.radius > floorAt(p.x, p.z, colliders, 0, CONFIG.rings.radius), `ring above floor ${p.toArray()}`);
    for (const c of colliders) {
      const near = Math.hypot(p.x - c.x, p.z - c.z) < c.r + CONFIG.rings.radius;
      const overlapY = p.y + CONFIG.rings.radius > c.bottom && p.y - CONFIG.rings.radius < c.top;
      assert.ok(!(near && overlapY), `ring overlaps collider ${p.toArray().map((v) => v.toFixed(1))}`);
    }
  }
});

check('autopilot through real step() collects every ring', () => {
  const s = createFlightState(CONFIG);
  let time = 0;
  while (ringCounts(rings).collected < rings.length && time < 900) {
    const target = nearestOpenRing(rings, s.position).position;
    const dx = target.x - s.position.x;
    const dz = target.z - s.position.z;
    const flat = Math.hypot(dx, dz);
    const yawErr = wrap(Math.atan2(-dx, -dz) - s.yaw);
    const pitchErr = Math.atan2(target.y - s.position.y, flat) - s.pitch;
    const controls = {
      yaw: Math.max(-1, Math.min(1, -yawErr * 3)),
      pitch: Math.max(-1, Math.min(1, pitchErr * 4)),
      throttle: Math.abs(yawErr) > 0.6 ? -1 : 0,
      boost: false,
    };
    step(s, controls, DT, CONFIG, colliders);
    collectRings(rings, s.position, CONFIG.rings.pickupRadius);
    time += DT;
  }
  console.log(`    collected ${ringCounts(rings).collected}/${rings.length} in ${time.toFixed(1)}s of sim time`);
  assert.equal(ringCounts(rings).collected, rings.length);
});

check('town draws within its batch budget and animation still moves', () => {
  const town = buildTown(layout);
  const instances = town.group.children.reduce((n, batch) => n + batch.count, 0);
  console.log(`    ${town.meshCount} meshes in ${town.batchCount} batches (budget ${CONFIG.render.townBatchBudget})`);
  assert.equal(instances, town.meshCount);
  assert.ok(town.batchCount <= CONFIG.render.townBatchBudget);
  const snapshot = () => town.group.children.map((batch) => Array.from(batch.instanceMatrix.array));
  town.update(0);
  const before = snapshot();
  town.update(1.7);
  const after = snapshot();
  const changed = before.flat().filter((v, i) => Math.abs(v - after.flat()[i]) > 1e-6).length;
  assert.ok(changed > 0 && changed < before.flat().length);
});

console.log(`\n${results.length} checks passed`);
