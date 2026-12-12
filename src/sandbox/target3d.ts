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
  /**
   * Rainbow color, without darkening: 0 is the picture's own orange, 1 the next rainbow color, and so on
   * (fractions blend between two, so a spin sweeps from one color to the next).
   */
  tint(g: THREE.Group, rainbow: number): void;
  /** Frees a target that's been taken off the field. */
  drop(g: THREE.Group): void;
  /** The flat face (for aiming and grabbing). */
  faceOf(g: THREE.Group): THREE.Mesh;
  dispose(): void;
};

/** Rainbow stops, as hue turns (degrees) from the picture's orange: orange, yellow, green, blue, violet, red. */
const RAINBOW = [0, 30, 100, 200, 255, 340];

/**
 * Unlit (looks the same from every side, whatever the sun is doing), with a hue turn: white stays white and
 * the colored rings change color at full brightness, never darker.
 */
function faceMat(tex: THREE.Texture) {
  const hue = { value: 0 };
  const m = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
  m.userData.hue = hue;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHue = hue;
    sh.fragmentShader = sh.fragmentShader
      .replace(
        'void main() {',
        `uniform float uHue;
vec3 hueTurn(vec3 c, float t) {
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), ch = mx - mn;
  if (ch < 1e-4) return c;
  float h = mx == c.r ? mod((c.g - c.b) / ch, 6.0) : mx == c.g ? (c.b - c.r) / ch + 2.0 : (c.r - c.g) / ch + 4.0;
  h = mod(h + t * 3.0 / 3.14159265, 6.0);
  vec3 k = clamp(abs(mod(h + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return mn + ch * k;
}
// Colored parts at full brightness so they pop; white and gray parts stay as they are.
vec3 brighten(vec3 c) {
  float mx = max(c.r, max(c.g, c.b));
  return mx - min(c.r, min(c.g, c.b)) > 0.15 ? c / mx : c;
}
void main() {`,
      )
      .replace('#include <map_fragment>', '#include <map_fragment>\n\tdiffuseColor.rgb = brighten(hueTurn(diffuseColor.rgb, uHue));');
  };
  return m;
}

/** onReady: the picture arrived, so draw again. */
export function targetKit(onReady: () => void): TargetKit {
  const tex = new THREE.Texture();
  tex.colorSpace = THREE.SRGBColorSpace;
  let loading = false;
  // Each target has its own material (for its own color); all are hidden until the picture arrives, so no blank square flashes.
  const mats: THREE.MeshBasicMaterial[] = [];
  let ready = false;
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
          ready = true;
          for (const m of mats) m.visible = true;
          onReady();
        });
      }
      const g = new THREE.Group();
      const post = new THREE.Mesh(postGeo, postMat);
      post.castShadow = true;
      post.scale.y = h / TARGET_Y;
      const mat = faceMat(tex);
      mat.visible = ready;
      mats.push(mat);
      const f = new THREE.Mesh(faceGeo, mat);
      f.position.y = h;
      // Tiny lift off the post so the post never pokes through the face.
      f.position.z = 0.08;
      g.add(post, f);
      return g;
    },
    face(g, cam, spin) {
      g.rotation.y = Math.atan2(cam.x - g.position.x, cam.z - g.position.z) + spin;
    },
    tint(g, rainbow) {
      const k = Math.floor(rainbow);
      const a = RAINBOW[k % RAINBOW.length];
      const b = RAINBOW[(k + 1) % RAINBOW.length];
      // Turn the short way round the color wheel.
      const d = ((b - a + 540) % 360) - 180;
      ((g.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial).userData.hue.value = ((a + d * (rainbow - k)) * Math.PI) / 180;
    },
    drop(g) {
      const m = (g.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mats.splice(mats.indexOf(m), 1);
      m.dispose();
    },
    faceOf: (g) => g.children[1] as THREE.Mesh,
    dispose() {
      tex.dispose();
      for (const x of [...mats, postMat]) x.dispose();
      for (const x of [faceGeo, postGeo]) x.dispose();
    },
  };
}
