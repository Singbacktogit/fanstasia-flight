import * as THREE from 'three/webgpu';
import { createRng } from '../random.js';
import { material, toonRamp } from './builders.js';

function skyDome(colors) {
  const geometry = new THREE.SphereGeometry(950, 32, 16);
  const top = new THREE.Color(colors.skyTop);
  const horizon = new THREE.Color(colors.skyHorizon);
  const bottom = new THREE.Color(colors.skyBottom);
  const pos = geometry.attributes.position;
  const out = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / 950;
    if (h >= 0) c.copy(horizon).lerp(top, Math.pow(h, 0.6));
    else c.copy(horizon).lerp(bottom, Math.min(1, -h * 4));
    c.toArray(out, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false,
  }));
}

function cobbleTexture(colors) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = `#${new THREE.Color(colors.cobbleDark).getHexString()}`;
  ctx.fillRect(0, 0, size, size);
  const rng = createRng(7);
  const base = new THREE.Color(colors.cobble);
  const cell = 32;
  for (let gy = 0; gy < size / cell; gy++) {
    for (let gx = 0; gx < size / cell; gx++) {
      const shade = base.clone().offsetHSL(rng.range(-0.02, 0.02), rng.range(-0.05, 0.05), rng.range(-0.08, 0.06));
      ctx.fillStyle = `#${shade.getHexString()}`;
      const ox = (gy % 2) * cell * 0.5;
      const x = gx * cell + ox + rng.range(-2, 2);
      const y = gy * cell + rng.range(-2, 2);
      for (const dx of [0, -size]) {
        ctx.beginPath();
        ctx.roundRect(x + dx + 2, y + 2, cell - 4, cell - 4, 9);
        ctx.fill();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function hills(colors) {
  const g = new THREE.Group();
  const rng = createRng(99);
  const geometry = new THREE.ConeGeometry(1, 1, 7);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + rng.range(-0.08, 0.08);
    const r = rng.range(430, 560);
    const h = rng.range(40, 110);
    const m = new THREE.Mesh(geometry, material(rng.pick(colors.leaf)));
    m.position.set(Math.sin(a) * r, h / 2 - 2, Math.cos(a) * r);
    m.scale.set(rng.range(60, 110), h, rng.range(60, 110));
    g.add(m);
  }
  return g;
}

export function buildEnvironment(scene, config) {
  const { colors, world, render } = config;
  scene.background = new THREE.Color(colors.fog);
  scene.fog = new THREE.Fog(colors.fog, render.fogNear, render.fogFar);
  scene.add(skyDome(colors));

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(world.groundExtent, world.groundExtent),
    material(colors.grass),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const texture = cobbleTexture(colors);
  texture.repeat.set(world.cobbleRadius / 8, world.cobbleRadius / 8);
  const cobble = new THREE.Mesh(
    new THREE.CircleGeometry(world.cobbleRadius, 72),
    new THREE.MeshToonNodeMaterial({ map: texture, gradientMap: toonRamp }),
  );
  cobble.rotation.x = -Math.PI / 2;
  cobble.position.y = 0.08;
  scene.add(cobble);

  scene.add(hills(colors));

  scene.add(new THREE.HemisphereLight(colors.hemiSky, colors.hemiGround, 1.4));
  const sun = new THREE.DirectionalLight(colors.sun, 2.2);
  sun.position.set(160, 240, 90);
  const { mapSize, extent, bias, normalBias } = render.shadow;
  sun.castShadow = true;
  sun.shadow.mapSize.set(mapSize, mapSize);
  Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: 700 });
  sun.shadow.camera.updateProjectionMatrix();
  Object.assign(sun.shadow, { bias, normalBias });
  scene.add(sun);
  ground.receiveShadow = cobble.receiveShadow = true;
}
