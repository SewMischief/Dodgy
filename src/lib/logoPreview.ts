import * as THREE from 'three';
import { typeById } from './library';
import { logoLayer } from './logoPaint';
import type { LogoPic } from './logos';
import { placeBunker, toWorld } from './scene3d';
import type { BunkerType } from './types';

/** A logo on the front of a big brick, as a picture. One quick drawing, and its graphics memory goes right back. */
export async function logoPreview(library: BunkerType[], logo: LogoPic): Promise<string> {
  const t = typeById(library, 'giantbrick');
  if (!t) return logo.url;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(496, 320, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9fb08a, 2.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(6, 8, 5);
  scene.add(sun);
  const b = { id: 'b', typeId: t.id, x: 75, y: 60, rot: 0, orientation: 'upright' as const, flip: false };
  const bunker = placeBunker(b, t);
  bunker.updateMatrix();
  scene.add(bunker);
  const layer = logoLayer(scene, new THREE.MeshStandardMaterial({ roughness: 0.5 }), () => {});
  const at = toWorld(b.x, b.y);
  const camera = new THREE.PerspectiveCamera(34, 496 / 320, 0.1, 100);
  camera.position.set(at.x + 14.5, 4.6, at.z + 4.2);
  camera.lookAt(at.x + 4, 2.65, at.z);
  try {
    await layer.set([{ t, o: 'upright', over: false, logo: logo.id, at: bunker.matrix }], [logo]);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  } finally {
    layer.dispose();
    (bunker.material as THREE.Material).dispose();
    bunker.geometry.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
