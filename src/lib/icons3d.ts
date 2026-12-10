import * as THREE from 'three';
import type { BunkerType } from './types';
import { palette } from './library';
import { bunkerMesh, patchBunkerMaterial, setBunkerColors } from './scene3d';

// Small 3D pictures of each bunker for the sidebar, in the same glossy look as the 3D view.
export async function renderBunkerIcons(lib: BunkerType[], size = 160): Promise<Record<string, string>> {
  setBunkerColors(palette.body, palette.cap);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x9cc4ea);
  const env = pmrem.fromScene(envScene);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.6;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445533, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(4, 8, 6);
  scene.add(sun);

  const mat = patchBunkerMaterial(new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
  const plainMat = new THREE.MeshPhysicalMaterial({ color: 0xf2f2f2, roughness: 0.35, clearcoat: 0.4 });
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 500);
  const out: Record<string, string> = {};

  for (const t of lib) {
    const geo = bunkerMesh(t, t.orientations[0]);
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const center = bb.getCenter(new THREE.Vector3());
    const radius = bb.getSize(new THREE.Vector3()).length() / 2;
    const body = new THREE.Mesh(geo, t.shape === 'startbase' ? plainMat : mat);
    scene.add(body);
    const dir = new THREE.Vector3(1.1, 0.75, 1.4).normalize();
    const dist = (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.02;
    camera.position.copy(center).addScaledVector(dir, dist);
    camera.lookAt(center);
    renderer.render(scene, camera);
    out[t.id] = renderer.domElement.toDataURL('image/png');
    scene.remove(body);
    geo.dispose();
    // Let the page breathe between pictures.
    await new Promise((r) => setTimeout(r, 0));
  }
  mat.dispose();
  plainMat.dispose();
  env.dispose();
  pmrem.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
