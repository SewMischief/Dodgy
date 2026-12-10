import * as THREE from 'three';
import type { BunkerType } from './types';
import { airUniform, bunkerMesh, patchBunkerMaterial } from './scene3d';

// Small, slightly cartoonish 3D pictures of each bunker for the sidebar.
export async function renderBunkerIcons(lib: BunkerType[], size = 160): Promise<Record<string, string>> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(4, 8, 6);
  scene.add(sun);

  // Three flat shades, like a cartoon.
  const steps = new Uint8Array([90, 170, 255]);
  const gradient = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  const toon = patchBunkerMaterial(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient }));
  const air = airUniform.value;
  airUniform.value = 0;
  const outlineMat = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide });
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 500);
  const out: Record<string, string> = {};

  for (const t of lib) {
    const geo = bunkerMesh(t, t.orientations[0]);
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const center = bb.getCenter(new THREE.Vector3());
    const radius = bb.getSize(new THREE.Vector3()).length() / 2;
    const group = new THREE.Group();
    const body = new THREE.Mesh(geo, toon);
    const outline = new THREE.Mesh(geo, outlineMat);
    // A slightly bigger, inside-out copy makes the dark cartoon outline.
    const k = 1 + 0.12 / Math.max(1, radius);
    outline.scale.setScalar(k);
    outline.position.set(-center.x * (k - 1), -center.y * (k - 1), -center.z * (k - 1));
    group.add(outline, body);
    scene.add(group);
    const dir = new THREE.Vector3(1.1, 0.75, 1.4).normalize();
    const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.02;
    camera.position.copy(center).addScaledVector(dir, dist);
    camera.lookAt(center);
    renderer.render(scene, camera);
    out[t.id] = renderer.domElement.toDataURL('image/png');
    scene.remove(group);
    geo.dispose();
    // Let the page breathe between pictures.
    await new Promise((r) => setTimeout(r, 0));
  }
  airUniform.value = air;
  toon.dispose();
  outlineMat.dispose();
  gradient.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
