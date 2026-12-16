import * as THREE from 'three';
import { toWorld } from './scene3d';
import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import type { Opp } from './sight';

/**
 * Opps in 3D: each one is a small lighthouse post at their spot (lamp at eye height, a nose showing which way
 * they look), and what they see lies on the field as a painted picture (sightPaint.ts), the same math as the
 * minimap. Always daylight (Goldy): no lights are added, so it costs one extra draw on the ground and a few
 * small meshes per opp, redrawn only when something changes.
 */
export interface Sight3d {
  /** `ground` is the painted picture of what they see, laid on the field. */
  set: (list: Array<Opp & { eye: number }>, ground: HTMLCanvasElement) => void;
  dispose: () => void;
}

export function makeSight3d(scene: THREE.Scene): Sight3d {
  const group = new THREE.Group();
  group.name = 'opps';
  scene.add(group);
  const made: THREE.Object3D[] = [];
  // Unlit, so it reads the same in every theme's light.
  let groundTex: THREE.CanvasTexture | null = null;
  const groundMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, toneMapped: false });
  const groundGeo = new THREE.PlaneGeometry(FIELD_LENGTH, FIELD_WIDTH);
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = 0.05;
  groundMesh.renderOrder = 2;
  groundMesh.visible = false;
  group.add(groundMesh);
  // Shared by every post; only the colored parts get their own material.
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.18, 1, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  const bandGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.5, 10);
  const lampGeo = new THREE.SphereGeometry(0.42, 16, 12);
  const noseGeo = new THREE.ConeGeometry(0.28, 0.9, 12);
  const ringGeo = new THREE.RingGeometry(0.8, 1.15, 28);

  const clear = () => {
    for (const o of made) {
      group.remove(o);
      o.traverse((c) => {
        const mat = (c as THREE.Mesh).material as THREE.Material | undefined;
        if (mat && mat !== poleMat) mat.dispose();
      });
    }
    made.length = 0;
  };

  const set: Sight3d['set'] = (list, ground) => {
    clear();
    if (!groundTex || groundTex.image !== ground) {
      groundTex?.dispose();
      groundTex = new THREE.CanvasTexture(ground);
      groundTex.colorSpace = THREE.SRGBColorSpace;
      groundTex.anisotropy = 4;
      groundMat.map = groundTex;
      groundMat.needsUpdate = true;
    }
    groundTex.needsUpdate = true;
    groundMesh.visible = list.some((w) => w.on);
    for (const w of list) {
      const p = toWorld(w.x, w.y);
      const color = new THREE.Color(w.color);
      const a = (w.dir * Math.PI) / 180;
      const post = new THREE.Group();
      post.position.set(p.x, 0, p.z);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.scale.y = w.eye;
      pole.position.y = w.eye / 2;
      const band = new THREE.Mesh(bandGeo, new THREE.MeshBasicMaterial({ color }));
      band.position.y = w.eye * 0.55;
      const lamp = new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ color: w.on ? 0xffffff : color }));
      lamp.position.y = w.eye;
      // Field +x is world +x and field +y is world +z (see toWorld), so the nose turns by -dir.
      const nose = new THREE.Mesh(noseGeo, new THREE.MeshBasicMaterial({ color }));
      nose.rotation.z = -Math.PI / 2;
      nose.position.x = 0.6;
      const noseHolder = new THREE.Group();
      noseHolder.position.y = w.eye;
      noseHolder.rotation.y = -a;
      noseHolder.add(nose);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      post.add(pole, band, lamp, noseHolder, ring);
      group.add(post);
      made.push(post);
    }
  };

  return {
    set,
    dispose: () => {
      clear();
      groundTex?.dispose();
      for (const x of [groundMat, groundGeo, poleGeo, poleMat, bandGeo, lampGeo, noseGeo, ringGeo]) x.dispose();
      scene.remove(group);
    },
  };
}
