import * as THREE from 'three';
// Its own small file, fetched only the first time targets stand up (not part of the 3D view's code).
import faceUrl from './assets/target-face.png?no-inline';
import { TARGET_R, TARGET_Y } from './play';

/**
 * Sandbox shooting target: Kenney's big target as one flat picture (2 triangles) that turns to face you,
 * on a thin post. 2 ft across, its center at a height you pick (4 ft unless changed). The picture is a 3.5 KB PNG.
 */
export type TargetKit = {
  /** A target whose center stands h feet up. */
  make(h: number): THREE.Group;
  /** Turns the face toward the camera (around the upright axis only, so it stays level), plus a spin angle. */
  face(g: THREE.Group, cam: THREE.Vector3, spin: number): void;
  down(g: THREE.Group): void;
  /** The flat face (for aiming and grabbing). */
  faceOf(g: THREE.Group): THREE.Mesh;
  dispose(): void;
};

/** onReady: the picture arrived, so draw again. */
export function targetKit(onReady: () => void): TargetKit {
  const tex = new THREE.Texture();
  tex.colorSpace = THREE.SRGBColorSpace;
  let loading = false;
  // Unlit so it looks the same from every side, whatever the sun is doing.
  const upMat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
  const downMat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, color: 0x8a8a8a });
  // Hidden until the picture arrives (a split second), so no blank square flashes.
  upMat.visible = downMat.visible = false;
  const faceGeo = new THREE.PlaneGeometry(TARGET_R * 2, TARGET_R * 2);
  const postGeo = new THREE.CylinderGeometry(0.07, 0.07, TARGET_Y, 6, 1, true);
  postGeo.translate(0, TARGET_Y / 2, 0);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.7 });
  return {
    make(h) {
      if (!loading) {
        loading = true;
        new THREE.ImageLoader().load(faceUrl, (img) => {
          tex.image = img;
          tex.needsUpdate = true;
          upMat.visible = downMat.visible = true;
          onReady();
        });
      }
      const g = new THREE.Group();
      const post = new THREE.Mesh(postGeo, postMat);
      post.castShadow = true;
      post.scale.y = h / TARGET_Y;
      const f = new THREE.Mesh(faceGeo, upMat);
      f.position.y = h;
      // Tiny lift off the post so the post never pokes through the face.
      f.position.z = 0.08;
      g.add(post, f);
      return g;
    },
    face(g, cam, spin) {
      g.rotation.y = Math.atan2(cam.x - g.position.x, cam.z - g.position.z) + spin;
    },
    down(g) {
      (g.children[1] as THREE.Mesh).material = downMat;
    },
    faceOf: (g) => g.children[1] as THREE.Mesh,
    dispose() {
      tex.dispose();
      for (const x of [upMat, downMat, postMat]) x.dispose();
      for (const x of [faceGeo, postGeo]) x.dispose();
    },
  };
}
