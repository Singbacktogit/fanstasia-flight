import * as THREE from 'three/webgpu';
import { toonOutlinePass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { CONFIG } from './config.js';
import { createGameState } from './game/state.js';
import { createFlightState, resetFlightState, step, forwardOf, isBoosting, floorAt } from './game/flight.js';
import { createRings, collectRings, ringCounts, nearestOpenRing, resetRings } from './game/rings.js';
import { generateTownLayout, collidersOf } from './world/townLayout.js';
import { buildTown } from './world/builders.js';
import { buildEnvironment } from './world/environment.js';
import { createSparkles, createTrail } from './world/particles.js';
import { createCraft } from './world/craft.js';
import { createRingView } from './world/ringView.js';
import { createInput } from './input.js';
import { createUI } from './ui/ui.js';

const KEY_ACTIONS = {
  escape: { playing: 'pause', paused: 'resume' },
  confirm: { title: 'start', finished: 'restart' },
  blur: { playing: 'pause' },
};

const layout = generateTownLayout(CONFIG);
const colliders = collidersOf(layout);
const rings = createRings(CONFIG, colliders);
const flight = createFlightState(CONFIG);
const machine = createGameState('title');
const input = createInput(window);
const ui = createUI(document.getElementById('ui'), { send: (event) => machine.send(event), layout, config: CONFIG });
let elapsed = 0;

ui.showPhase(machine.phase);

async function main() {
  const forceWebGL = new URLSearchParams(location.search).has('webgl');
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, CONFIG.render.maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  document.getElementById('app').appendChild(renderer.domElement);
  await renderer.init();

  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2 (fallback)';
  console.info(`[Fantasia Flight] renderer backend: ${backend}`);

  const cam = CONFIG.camera;
  const camera = new THREE.PerspectiveCamera(cam.fov, window.innerWidth / window.innerHeight, cam.near, cam.far);
  const scene = new THREE.Scene();
  buildEnvironment(scene, CONFIG);
  const town = buildTown(layout);
  const ringView = createRingView(rings, CONFIG);
  const craft = createCraft(CONFIG.colors);
  const sparkles = createSparkles(CONFIG);
  const trail = createTrail(CONFIG);
  scene.add(town.group, ringView.group, craft.root, sparkles.mesh, trail.mesh);
  craft.root.traverse((o) => { o.castShadow = true; });

  const pipeline = new THREE.RenderPipeline(renderer);
  const outline = CONFIG.render.outline;
  const scenePass = toonOutlinePass(scene, camera, new THREE.Color(outline.color), outline.thickness);
  const color = scenePass.getTextureNode('output');
  const b = CONFIG.render.bloom;
  pipeline.outputNode = color.add(bloom(color, b.strength, b.radius, b.threshold));

  const lookTarget = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const emitterWorld = new THREE.Vector3();
  const towerFocus = new THREE.Vector3(0, CONFIG.town.towerHeight * 0.55, 0);

  const resetRun = () => {
    resetFlightState(flight, CONFIG);
    resetRings(rings);
    trail.clear();
    elapsed = 0;
    snapChaseCamera();
  };

  const ON_EVENT = {
    start: resetRun,
    restart: resetRun,
    finish: () => ui.showFinish(elapsed),
  };

  machine.subscribe(({ phase, event }) => {
    ON_EVENT[event]?.();
    ui.showPhase(phase);
  });
  input.onAction((action) => {
    const event = KEY_ACTIONS[action]?.[machine.phase];
    if (event) machine.send(event);
  });

  function chaseTarget(out) {
    forwardOf(flight.yaw, flight.pitch * 0.35, forward);
    return out.copy(flight.position).addScaledVector(forward, -cam.distance).add({ x: 0, y: cam.height, z: 0 });
  }

  function snapChaseCamera() {
    camera.position.copy(chaseTarget(desired));
    lookTarget.copy(flight.position).addScaledVector(forwardOf(flight.yaw, flight.pitch), cam.lookAhead);
  }

  function updateChaseCamera(dt, boosting) {
    const k = 1 - Math.exp(-cam.followLerp * dt);
    camera.position.lerp(chaseTarget(desired), k);
    const minY = floorAt(camera.position.x, camera.position.z, colliders, CONFIG.world.groundY, 1) + 1.5;
    camera.position.y = Math.max(camera.position.y, minY);
    desired.copy(flight.position).addScaledVector(forwardOf(flight.yaw, flight.pitch), cam.lookAhead);
    lookTarget.lerp(desired, 1 - Math.exp(-cam.followLerp * 1.6 * dt));
    camera.lookAt(lookTarget);
    camera.rotateZ(flight.roll * 0.25);
    const fov = boosting ? cam.boostFov : cam.fov;
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-cam.fovLerp * dt));
    camera.updateProjectionMatrix();
  }

  function orbitCamera(t, focus, radius, height) {
    const a = t * cam.titleOrbitSpeed;
    camera.position.set(focus.x + Math.sin(a) * radius, focus.y + height, focus.z + Math.cos(a) * radius);
    camera.lookAt(focus);
    camera.fov += (cam.fov - camera.fov) * 0.1;
    camera.updateProjectionMatrix();
  }

  const PHASE_UPDATE = {
    title: (dt, t) => orbitCamera(t, towerFocus, cam.titleOrbitRadius, cam.titleOrbitHeight),
    playing: (dt) => {
      const controls = input.read();
      step(flight, controls, dt, CONFIG, colliders);
      elapsed += dt;
      for (const ring of collectRings(rings, flight.position, CONFIG.rings.pickupRadius)) {
        trail.burst(ring.position);
        ui.pulseRings();
      }
      const boosting = isBoosting(flight, controls);
      craft.emitter.getWorldPosition(emitterWorld);
      trail.emit(emitterWorld, dt, boosting);
      updateChaseCamera(dt, boosting);
      if (ringCounts(rings).collected === rings.length) machine.send('finish');
    },
    paused: () => {},
    finished: (dt, t) => orbitCamera(t * 4, flight.position, 22, 8),
  };

  const timer = new THREE.Timer();
  timer.connect(document);
  let t = 0;

  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), CONFIG.render.maxDt);
    const live = machine.phase !== 'paused';
    if (live) t += dt;

    PHASE_UPDATE[machine.phase](dt, t);

    if (live) {
      craft.sync(flight, t);
      town.update(t);
      sparkles.update(t, dt, flight.position);
      trail.update(dt);
    }
    const next = nearestOpenRing(rings, flight.position);
    ringView.update(t, live ? dt : 0, next);
    if (machine.phase !== 'title') {
      ui.updateHud({ flight, rings, counts: ringCounts(rings), next, time: elapsed });
    }
    pipeline.render();
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  ui.ready(backend);

  if (import.meta.env.DEV) {
    window.__fantasia = { machine, flight, rings, colliders, layout, backend, CONFIG, renderer };
  }
}

main().catch((error) => {
  console.error('[Fantasia Flight] failed to start', error);
  ui.fail(`Could not start the renderer: ${error.message}`);
});
