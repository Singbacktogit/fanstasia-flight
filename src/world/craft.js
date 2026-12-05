import * as THREE from 'three/webgpu';
import { material } from './builders.js';

export function createCraft(colors) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 4.4, 8), material(colors.broom));
  handle.rotation.x = Math.PI / 2;
  const bristles = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.8, 10, 1, true), material(colors.bristle, { flat: false }));
  bristles.rotation.x = -Math.PI / 2;
  bristles.position.z = 2.5;
  const binding = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 6, 12), material(colors.jade));
  binding.position.z = 1.7;
  const tipGlow = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), material(colors.jadeGlow, { emissive: colors.jadeGlow, intensity: 4 }));
  tipGlow.position.z = -2.3;

  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 10), material(colors.robe));
  robe.position.set(0, 0.75, 0.3);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), material(0xf1c9a5, { flat: false }));
  head.position.set(0, 1.65, 0.25);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 14), material(colors.hat));
  brim.position.set(0, 1.85, 0.25);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.95, 10), material(colors.hat));
  hat.position.set(0, 2.3, 0.35);
  hat.rotation.x = 0.35;
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), material(colors.jadeGlow, { emissive: colors.jadeGlow, intensity: 3 }));
  star.position.set(0, 2.05, 0.05);

  body.add(handle, bristles, binding, tipGlow, robe, head, brim, hat, star);

  const emitter = new THREE.Object3D();
  emitter.position.set(0, 0, 3.3);
  body.add(emitter);

  return {
    root,
    emitter,
    sync(state, t) {
      root.position.copy(state.position);
      root.rotation.set(state.pitch, state.yaw, state.roll, 'YXZ');
      body.position.y = Math.sin(t * 2.2) * 0.12;
      body.rotation.z = Math.sin(t * 1.3) * 0.04;
    },
  };
}
