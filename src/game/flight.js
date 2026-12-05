import { Vector3 } from 'three';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const approach = (value, target, rate, dt) => value + (target - value) * (1 - Math.exp(-rate * dt));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createFlightState(config) {
  const f = config.flight;
  return {
    position: new Vector3(...f.startPosition),
    velocity: new Vector3(),
    yaw: f.startYaw,
    pitch: 0,
    roll: 0,
    speed: f.cruiseSpeed,
    boostEnergy: 1,
  };
}

export function resetFlightState(state, config) {
  const fresh = createFlightState(config);
  state.position.copy(fresh.position);
  state.velocity.set(0, 0, 0);
  Object.assign(state, { yaw: fresh.yaw, pitch: 0, roll: 0, speed: fresh.speed, boostEnergy: 1 });
  return state;
}

export function forwardOf(yaw, pitch, out = new Vector3()) {
  const c = Math.cos(pitch);
  return out.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c);
}

export function isBoosting(state, input) {
  return input.boost && state.boostEnergy > 0;
}

export function step(state, input, dt, config, colliders = []) {
  const f = config.flight;
  const w = config.world;
  const pitchIn = f.invertPitch ? -input.pitch : input.pitch;

  state.roll = approach(state.roll, -input.yaw * f.maxBank, input.yaw ? f.bankRate : f.bankLevelRate, dt);
  state.yaw = wrapAngle(state.yaw + (state.roll / f.maxBank) * f.turnRate * dt);

  state.pitch = pitchIn
    ? clamp(state.pitch + pitchIn * f.pitchRate * dt, -f.maxPitch, f.maxPitch)
    : approach(state.pitch, 0, f.pitchLevelRate, dt);

  steerInsideBounds(state, dt, w);

  const boosting = isBoosting(state, input);
  const t = clamp(input.throttle, -1, 1);
  const cruiseTarget = t >= 0
    ? f.cruiseSpeed + (f.maxSpeed - f.cruiseSpeed) * t
    : f.cruiseSpeed + (f.minSpeed - f.cruiseSpeed) * -t;
  state.speed = Math.max(f.minSpeed, approach(state.speed, boosting ? f.boostSpeed : cruiseTarget, f.accel, dt));
  state.boostEnergy = clamp(state.boostEnergy + (input.boost ? -f.boostDrain : f.boostRegen) * dt, 0, 1);

  forwardOf(state.yaw, state.pitch, state.velocity).multiplyScalar(state.speed);
  state.position.addScaledVector(state.velocity, dt);
  resolveCollisions(state, colliders, f, w);
  return state;
}

function steerInsideBounds(state, dt, w) {
  const p = state.position;
  const over = Math.max(Math.abs(p.x), Math.abs(p.z)) - (w.half - w.softMargin);
  if (over > 0) {
    const strength = clamp(over / w.softMargin, 0, 1);
    const toCenter = Math.atan2(p.x, p.z);
    state.yaw = wrapAngle(state.yaw + wrapAngle(toCenter - state.yaw) * (1 - Math.exp(-w.turnBackRate * strength * dt)));
  }
  if (p.y > w.ceiling) {
    state.pitch = approach(state.pitch, -0.35, w.ceilingPush * clamp((p.y - w.ceiling) / 20, 0.2, 1), dt);
  }
  p.x = clamp(p.x, -w.hardLimit, w.hardLimit);
  p.z = clamp(p.z, -w.hardLimit, w.hardLimit);
  p.y = Math.min(p.y, w.ceiling + 25);
}

export function resolveCollisions(state, colliders, f, w) {
  const p = state.position;
  const c = f.clearance;
  for (const col of colliders) {
    const dx = p.x - col.x;
    const dz = p.z - col.z;
    const reach = col.r + c;
    const d2 = dx * dx + dz * dz;
    if (d2 >= reach * reach || p.y > col.top + c || p.y < col.bottom - c) continue;

    const d = Math.sqrt(d2);
    const up = col.top + c - p.y;
    const down = col.bottom > w.groundY ? p.y - (col.bottom - c) : Infinity;
    const side = reach - d;

    if (up <= f.stepLimit) {
      p.y = col.top + c;
      state.pitch = Math.max(state.pitch, 0);
    } else if (down <= side) {
      p.y = col.bottom - c;
      state.pitch = Math.min(state.pitch, 0);
    } else if (d > 1e-6) {
      p.x = col.x + (dx / d) * reach;
      p.z = col.z + (dz / d) * reach;
    } else {
      p.x = col.x + reach;
    }
  }
  if (p.y < w.groundY + c) {
    p.y = w.groundY + c;
    state.pitch = Math.max(state.pitch, 0);
  }
}

export function floorAt(x, z, colliders, groundY, margin = 0) {
  let floor = groundY;
  for (const col of colliders) {
    if (col.bottom > groundY) continue;
    const dx = x - col.x;
    const dz = z - col.z;
    const reach = col.r + margin;
    if (dx * dx + dz * dz < reach * reach) floor = Math.max(floor, col.top);
  }
  return floor;
}
