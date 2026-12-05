import * as THREE from 'three/webgpu';
import { material } from './builders.js';

export function createRingView(rings, config) {
  const { colors, rings: r } = config;
  const group = new THREE.Group();
  const outerGeo = new THREE.TorusGeometry(r.radius, r.tube, 10, 48);
  const innerGeo = new THREE.TorusGeometry(r.radius * 0.82, r.tube * 0.3, 6, 48);
  const beamGeo = new THREE.CylinderGeometry(0.35, 0.35, 1, 6, 1, true);
  const goldMat = material(colors.ring, { emissive: colors.ring, intensity: 1.6, flat: false });
  const nextMat = material(colors.ringNext, { emissive: colors.ringNext, intensity: 2.6, flat: false });
  const innerMat = material(colors.jadeGlow, { emissive: colors.jadeGlow, intensity: 2.2 });
  const beamMat = new THREE.MeshBasicMaterial({
    color: colors.ringNext, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false,
  });

  const views = rings.map((ring) => {
    const holder = new THREE.Group();
    holder.position.copy(ring.position);
    holder.rotation.y = ring.yaw;
    const outer = new THREE.Mesh(outerGeo, goldMat);
    const inner = new THREE.Mesh(innerGeo, innerMat);
    const beamHeight = 120;
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.scale.set(1, beamHeight, 1);
    beam.position.y = r.radius + beamHeight / 2;
    holder.add(outer, inner, beam);
    group.add(holder);
    return { holder, outer, inner, beam, scale: 1 };
  });

  return {
    group,
    update(t, dt, next) {
      rings.forEach((ring, i) => {
        const v = views[i];
        v.scale = ring.collected ? Math.max(0, v.scale - dt * 3.5) : 1;
        const isNext = ring === next;
        const pulse = isNext ? 1 + Math.sin(t * 4) * 0.06 : 1;
        v.holder.visible = v.scale > 0;
        v.holder.scale.setScalar(v.scale * pulse);
        v.outer.material = isNext ? nextMat : goldMat;
        v.beam.visible = isNext && !ring.collected;
        v.inner.rotation.z = t * r.spin * (i % 2 ? 1 : -1);
      });
    },
  };
}
