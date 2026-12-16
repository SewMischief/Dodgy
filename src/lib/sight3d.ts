import * as THREE from 'three';
import { toWorld } from './scene3d';
import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import type { Watcher } from './sight';

/**
 * Watchers in 3D: each one is a small lighthouse post at their spot (lamp at eye height), and with the
 * flashlight on, a spotlight from their eyes lights only what they can see. The bunkers' shadows from that
 * light are exactly the ground and bunker faces hidden from them, so the 3D view and the real shapes agree.
 *
 * Lights only cost a draw when something changes (the 3D view draws on demand, and shadow maps only
 * update when told), but every lit flashlight adds a shadow lookup to each pixel, so lights exist only
 * while their flashlight is on.
 */

export interface SightLook {
  /** Dim the daylight while any flashlight is on, so lit and hidden ground stand apart. */
  dusk: boolean;
}

export interface Sight3d {
  /** `ground` is the painted picture of what they see (sightPaint.ts), laid on the field. */
  set: (list: Array<Watcher & { eye: number }>, look: SightLook, ground: HTMLCanvasElement) => void;
  /** Call after the sun's shadows are turned on or off: lit flashlights still need the shadow maps. */
  keepShadows: (sunOn: boolean) => void;
  dispose: () => void;
}

const DUSK = 0.28;

export function makeSight3d(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Sight3d {
  let sunOn = renderer.shadowMap.enabled;
  const group = new THREE.Group();
  group.name = 'watchers';
  scene.add(group);
  const made: Array<THREE.Object3D> = [];
  // What they see on the ground: the same picture as the minimap's, just above the turf. Unlit, so it reads
  // the same in every light (a light held at eye height only grazes the ground far away).
  let groundTex: THREE.CanvasTexture | null = null;
  const groundMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, toneMapped: false });
  const groundGeo = new THREE.PlaneGeometry(FIELD_LENGTH, FIELD_WIDTH);
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.position.y = 0.05;
  groundMesh.renderOrder = 2;
  groundMesh.visible = false;
  group.add(groundMesh);
  let on = false;
  let dimmed = false;
  // Daylight to dim at dusk: every light that isn't ours, with its normal strength.
  const day = new Map<THREE.Light, number>();
  let envDay = scene.environmentIntensity;

  const clear = () => {
    for (const o of made) {
      group.remove(o);
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | undefined;
        mat?.dispose();
        if ((c as THREE.SpotLight).isSpotLight) (c as THREE.SpotLight).dispose();
      });
    }
    made.length = 0;
  };

  const shadowsNeeded = (want: boolean) => {
    const need = want || sunOn;
    if (renderer.shadowMap.enabled === need) return;
    renderer.shadowMap.enabled = need;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((m) => (m.needsUpdate = true));
    });
  };

  const dim = (want: boolean) => {
    if (want === dimmed) return;
    if (want) {
      day.clear();
      scene.traverse((o) => {
        const l = o as THREE.Light;
        if (l.isLight && !(l as THREE.SpotLight).isSpotLight) day.set(l, l.intensity);
      });
      envDay = scene.environmentIntensity;
      day.forEach((v, l) => (l.intensity = v * DUSK));
      scene.environmentIntensity = envDay * DUSK;
    } else {
      day.forEach((v, l) => (l.intensity = v));
      scene.environmentIntensity = envDay;
    }
    dimmed = want;
  };

  const set: Sight3d['set'] = (list, look, ground) => {
    clear();
    on = list.some((w) => w.on);
    if (!groundTex || groundTex.image !== ground) {
      groundTex?.dispose();
      groundTex = new THREE.CanvasTexture(ground);
      groundTex.colorSpace = THREE.SRGBColorSpace;
      groundTex.anisotropy = 4;
      groundMat.map = groundTex;
      groundMat.needsUpdate = true;
    }
    groundTex.needsUpdate = true;
    groundMesh.visible = on;
    for (const w of list) {
      const p = toWorld(w.x, w.y);
      const color = new THREE.Color(w.color);
      const a = (w.dir * Math.PI) / 180;
      // Field +x is world +x and field +y is world +z (see toWorld).
      const ahead = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const post = new THREE.Group();
      post.position.set(p.x, 0, p.z);
      // The lighthouse: a slim post up to eye height, a lamp, and a ring on the ground.
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, w.eye, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
      pole.position.y = w.eye / 2;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 10), new THREE.MeshBasicMaterial({ color }));
      band.position.y = w.eye * 0.55;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshBasicMaterial({ color: w.on ? 0xffffff : color }));
      lamp.position.y = w.eye;
      // A short nose on the lamp shows which way they look even with the flashlight off.
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 12), new THREE.MeshBasicMaterial({ color }));
      nose.rotation.z = -Math.PI / 2;
      const noseHolder = new THREE.Group();
      noseHolder.position.y = w.eye;
      noseHolder.rotation.y = -a;
      nose.position.x = 0.6;
      noseHolder.add(nose);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.15, 28), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      post.add(pole, band, lamp, noseHolder, ring);
      post.traverse((c) => {
        c.castShadow = false;
        c.receiveShadow = false;
      });
      group.add(post);
      made.push(post);
      if (!w.on) continue;
      const light = new THREE.SpotLight(color, look.dusk ? 3.2 : 2.2, 0, Math.min(Math.PI / 2 - 0.01, ((w.width / 2) * Math.PI) / 180), 0.08, 0);
      light.position.set(p.x, w.eye, p.z);
      light.target.position.set(p.x + ahead.x * 40, w.eye, p.z + ahead.z * 40);
      light.castShadow = true;
      light.shadow.mapSize.set(1024, 1024);
      light.shadow.camera.near = 0.3;
      light.shadow.camera.far = 220;
      light.shadow.bias = -0.0004;
      light.shadow.normalBias = 0.04;
      group.add(light, light.target);
      made.push(light, light.target);
    }
    dim(on && look.dusk);
    shadowsNeeded(on);
  };

  return {
    set,
    keepShadows: (sun) => {
      sunOn = sun;
      shadowsNeeded(on);
    },
    dispose: () => {
      dim(false);
      clear();
      groundTex?.dispose();
      groundMat.dispose();
      groundGeo.dispose();
      scene.remove(group);
    },
  };
}
