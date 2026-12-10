import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { BunkerType, Layout, Orientation, PlacedBunker } from './types';
import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import { NXL_BLUE, NXL_RED, sideProfile, trianglePts, typeById } from './library';

// 3D world: 1 unit = 1 foot. Field center at the origin. Field x -> world x, field y -> world z.
export const toWorld = (x: number, y: number) => new THREE.Vector3(x - FIELD_LENGTH / 2, 0, y - FIELD_WIDTH / 2);

// Bunkers are bags of air: every corner is rounded. Each shape is built as the hull of small
// spheres sitting inside its corners, which gives soft edges everywhere and keeps the outside
// size equal to the library numbers.
const SPHERE_DIRS: THREE.Vector3[] = (() => {
  const ico = new THREE.IcosahedronGeometry(1, 3);
  const pos = ico.getAttribute('position');
  const seen = new Set<string>();
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const k = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(v);
    }
  }
  ico.dispose();
  return out;
})();

/** Corner roundness in feet: generous, about a third of the smallest side. */
function roundness(...dims: number[]): number {
  return Math.min(1.5, Math.min(...dims) * 0.32);
}

function roundedHull(corners: THREE.Vector3[], r: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (const c of corners) for (const d of SPHERE_DIRS) pts.push(c.clone().addScaledVector(d, r));
  const hull = new ConvexGeometry(pts);
  hull.deleteAttribute('normal');
  hull.deleteAttribute('uv');
  const g = mergeVertices(hull, 1e-4);
  hull.dispose();
  g.computeVertexNormals();
  return g;
}

function boxCorners(L: number, H: number, W: number, r: number, y0 = 0): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const x of [-L / 2 + r, L / 2 - r]) for (const y of [y0 + r, y0 + H - r]) for (const z of [-W / 2 + r, W / 2 - r]) out.push(new THREE.Vector3(x, y, z));
  return out;
}

/** Triangle shrunk toward its middle so a rounded edge of radius r ends on the original outline. */
function insetTriangle(t: BunkerType, r: number): Array<[number, number]> {
  const p = trianglePts(t);
  const v: Array<[number, number]> = [[p[0], p[1]], [p[2], p[3]], [p[4], p[5]]];
  const side = (i: number, j: number) => Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1]);
  const per = side(0, 1) + side(1, 2) + side(2, 0);
  const area = Math.abs((v[1][0] - v[0][0]) * (v[2][1] - v[0][1]) - (v[2][0] - v[0][0]) * (v[1][1] - v[0][1])) / 2;
  const inr = (2 * area) / per;
  const cx = (v[0][0] + v[1][0] + v[2][0]) / 3;
  const cz = (v[0][1] + v[1][1] + v[2][1]) / 3;
  const k = Math.max(0.05, (inr - r) / inr);
  return v.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]);
}

function latheCylinder(r: number, h: number): THREE.BufferGeometry {
  const e = Math.min(r * 0.4, h * 0.2, 1);
  // Soft domed top, like the renders.
  const dome = Math.min(r * 0.75, h * 0.35);
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (i / 8);
    pts.push(new THREE.Vector2(r - e + Math.cos(a) * e, e + Math.sin(a) * e));
  }
  for (let i = 1; i <= 16; i++) {
    const a = (Math.PI / 2) * (i / 16);
    pts.push(new THREE.Vector2(Math.cos(a) * r, h - dome + Math.sin(a) * dome));
  }
  return new THREE.LatheGeometry(pts, 48);
}

function baseGeometry(t: BunkerType): THREE.BufferGeometry {
  const L = t.length;
  const W = t.width;
  const H = t.height;
  switch (t.shape) {
    case 'cylinder':
      return latheCylinder(L / 2, H);
    case 'beam': {
      // A long tube with rounded ends.
      const r = Math.min(H, W) / 2;
      const g = new THREE.CapsuleGeometry(r, Math.max(0.1, L - 2 * r), 12, 32);
      g.rotateZ(Math.PI / 2);
      g.translate(0, r, 0);
      return g;
    }
    case 'box':
      return roundedHull(boxCorners(L, H, W, roundness(L, H, W)), roundness(L, H, W));
    case 'startbase':
      return roundedHull(boxCorners(L, H, W, 0.4), 0.4);
    case 'wall': {
      // Low wall with three rounded bumps on top (guess from Goldy's photos).
      const base = H * 0.7;
      const r = roundness(base, W);
      const parts = [roundedHull(boxCorners(L, base, W, r), r)];
      const bw = L / 4.5;
      const rb = roundness(bw, W * 0.9);
      for (const x of [-L / 2 + bw * 0.7, 0, L / 2 - bw * 0.7]) {
        const g = roundedHull(boxCorners(bw, H - base + rb * 2, W * 0.9, rb, base - rb * 2), rb);
        g.translate(x, 0, 0);
        parts.push(g);
      }
      const g = mergeGeometries(parts)!;
      parts.forEach((p) => p.dispose());
      return g;
    }
    case 'wing':
    case 'giantwedge': {
      const r = roundness(L, H, W);
      const sx = Math.max(0.05, (L / 2 - r) / (L / 2));
      const sy = Math.max(0.05, (H / 2 - r) / (H / 2));
      const corners: THREE.Vector3[] = [];
      for (const [x, h] of sideProfile(t)) {
        for (const z of [-W / 2 + r, W / 2 - r]) corners.push(new THREE.Vector3(x * sx, H / 2 + (h - H / 2) * sy, z));
      }
      return roundedHull(corners, r);
    }
    case 'triprism': {
      const r = roundness(L, W, H);
      const tri = insetTriangle(t, r);
      const corners: THREE.Vector3[] = [];
      for (const [x, z] of tri) for (const y of [r, H - r]) corners.push(new THREE.Vector3(x, y, z));
      return roundedHull(corners, r);
    }
    case 'triangle': {
      // Three-sided pyramid with the peak over the middle, rounded all over.
      const r = roundness(L, H) * 0.8;
      const corners = insetTriangle(t, r).map(([x, z]) => new THREE.Vector3(x, r, z));
      corners.push(new THREE.Vector3(0, H - r, 0));
      return roundedHull(corners, r);
    }
    case 'pyramid': {
      const r = roundness(L, H) * 0.8;
      const b = L / 2 - r;
      const top = Math.max(0.05, (t.topSize ?? L / 2) / 2 - r * 0.6);
      const corners: THREE.Vector3[] = [];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        corners.push(new THREE.Vector3(sx * b, r, sz * b));
        corners.push(new THREE.Vector3(sx * top, H - r, sz * top));
      }
      return roundedHull(corners, r);
    }
    case 'plus': {
      const r = roundness(W, H);
      const a = roundedHull(boxCorners(L, H, W, r), r);
      const b = roundedHull(boxCorners(W, H, L, r), r);
      const g = mergeGeometries([a, b])!;
      a.dispose();
      b.dispose();
      return g;
    }
  }
}

/** Builds a bunker standing on the ground, centered on (0, 0), in its own frame. */
export function bunkerGeometry(t: BunkerType, o: Orientation): THREE.BufferGeometry {
  const g = baseGeometry(t);
  if (o === 'lying') g.rotateX(Math.PI / 2);
  if (o === 'onEnd') g.rotateZ(Math.PI / 2);
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  // Triangles are already centered on their middle point, like the 2D outline; only lift them.
  const keep = t.shape === 'triangle' || t.shape === 'triprism';
  g.translate(keep ? 0 : -(bb.min.x + bb.max.x) / 2, -bb.min.y, keep ? 0 : -(bb.min.z + bb.max.z) / 2);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

const RED = new THREE.Color(NXL_RED);
const BLUE = new THREE.Color(NXL_BLUE);
const WHITE = new THREE.Color('#f2f2f2');
const NONE = 1e6;

/** How far the top moves between fully deflated and fully inflated, in feet (about 1 ft on big bunkers). */
export function airTravel(t: BunkerType): number {
  return Math.min(1, Math.max(0.35, t.height / 5.5));
}

/**
 * Stores what the shader needs on every vertex: where the blue top starts, the bunker's height
 * and how much it can puff up or sag. The blue edge is then drawn as a clean line, not jagged.
 */
function paint(geo: THREE.BufferGeometry, t: BunkerType, _o: Orientation): THREE.BufferGeometry {
  const n = geo.getAttribute('position').count;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const H = bb.max.y - bb.min.y;
  let capY = bb.max.y - Math.min(0.9, H * 0.16);
  let capX = NONE;
  let base = RED;
  if (t.shape === 'startbase') {
    base = WHITE;
    capY = NONE;
  } else if (t.shape === 'beam') {
    capY = NONE;
    capX = t.length / 2 - t.height * 0.3;
  }
  const colors = new Float32Array(n * 3);
  const info = new Float32Array(n * 4);
  const travel = t.shape === 'startbase' ? 0 : airTravel(t);
  for (let i = 0; i < n; i++) {
    colors.set([base.r, base.g, base.b], i * 3);
    info.set([capY, H, travel, capX], i * 4);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aBunker', new THREE.BufferAttribute(info, 4));
  return geo;
}

/** Shared "air" setting: -1 fully deflated, 0 normal, 1 fully inflated. */
export const airUniform = { value: 0 };

/** Adds the blue top line and the bulge or sag to a material. */
export function patchBunkerMaterial(mat: THREE.Material): THREE.Material {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAir = airUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aBunker;
uniform float uAir;
varying vec2 vLocal;
varying vec2 vCap;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vLocal = vec2(position.y, abs(position.x));
vCap = vec2(aBunker.x, aBunker.w);
{
  float H = max(aBunker.y, 0.01);
  float T = aBunker.z;
  float f = clamp(position.y / H, 0.0, 1.0);
  // Top rises or sinks by half the travel; the sides bulge most at mid height.
  transformed.y += uAir * 0.5 * T * f * f;
  vec2 side = vec2(objectNormal.x, objectNormal.z);
  transformed.xz += side * uAir * 0.3 * T * sin(3.14159 * f);
}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vLocal;
varying vec2 vCap;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if (vLocal.x > vCap.x || vLocal.y > vCap.y) diffuseColor.rgb = vec3(${BLUE.r.toFixed(4)}, ${BLUE.g.toFixed(4)}, ${BLUE.b.toFixed(4)});`,
      );
  };
  mat.customProgramCacheKey = () => 'dodgy-bunker';
  return mat;
}

function bunkerMaterial(): THREE.Material {
  // Inflatable vinyl: fairly smooth with a soft sheen.
  return patchBunkerMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, envMapIntensity: 0.5 }));
}

export type GeoCache = Map<string, THREE.BufferGeometry>;

/** The painted shape for a bunker type, built once and shared by every copy. */
export function bunkerMesh(t: BunkerType, o: Orientation, cache?: GeoCache): THREE.BufferGeometry {
  const key = [t.id, o, t.length, t.width, t.height, t.topSize].join('|');
  let g = cache?.get(key);
  if (!g) {
    g = paint(bunkerGeometry(t, o), t, o);
    cache?.set(key, g);
  }
  return g;
}

const SHARED_MAT = bunkerMaterial();

export function placeBunker(b: Pick<PlacedBunker, 'x' | 'y' | 'rot' | 'orientation' | 'flip'>, t: BunkerType, cache?: GeoCache): THREE.Mesh {
  const mesh = new THREE.Mesh(bunkerMesh(t, b.orientation, cache), cache ? SHARED_MAT : bunkerMaterial());
  const p = toWorld(b.x, b.y);
  mesh.position.set(p.x, 0, p.z);
  mesh.rotation.y = (-b.rot * Math.PI) / 180;
  if (b.flip) mesh.scale.z = -1;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function grassTexture(stripes: boolean): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2f6a26';
  ctx.fillRect(0, 0, size, size);
  if (stripes) {
    // Mowing stripes: one light and one dark band per texture tile.
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fillRect(0, 0, size / 2, size);
  }
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 38;
    img.data[i] = Math.max(0, img.data[i] + n * 0.6);
    img.data[i + 1] = Math.max(0, img.data[i + 1] + n);
    img.data[i + 2] = Math.max(0, img.data[i + 2] + n * 0.4);
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const FIELD_PAD = 10; // feet of turf drawn around the lines

/** One big painted texture for the field: stripes, grass grain, grid lines and numbers. */
function fieldTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const PX = 16; // pixels per foot
  const W = (FIELD_LENGTH + FIELD_PAD * 2) * PX;
  const H = (FIELD_WIDTH + FIELD_PAD * 2) * PX;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2f6e24';
  ctx.fillRect(0, 0, W, H);
  const fx = (x: number) => (x + FIELD_PAD) * PX;
  const fy = (y: number) => (y + FIELD_PAD) * PX;
  // Mowing stripes every 10 ft.
  for (let x = -FIELD_PAD; x < FIELD_LENGTH + FIELD_PAD; x += 10) {
    if (Math.floor(x / 10) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(fx(x), 0, 10 * PX, H);
    }
  }
  // Grass grain.
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 34;
    d[i] += n * 0.5;
    d[i + 1] += n;
    d[i + 2] += n * 0.35;
  }
  ctx.putImageData(img, 0, 0);
  // Grid and boundary.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 0.22 * PX;
  ctx.beginPath();
  for (let x = 10; x < FIELD_LENGTH; x += 10) {
    ctx.moveTo(fx(x), fy(0));
    ctx.lineTo(fx(x), fy(FIELD_WIDTH));
  }
  for (let y = 10; y < FIELD_WIDTH; y += 10) {
    ctx.moveTo(fx(0), fy(y));
    ctx.lineTo(fx(FIELD_LENGTH), fy(y));
  }
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.4 * PX;
  ctx.strokeRect(fx(0), fy(0), FIELD_LENGTH * PX, FIELD_WIDTH * PX);
  ctx.beginPath();
  ctx.moveTo(fx(FIELD_LENGTH / 2), fy(0));
  ctx.lineTo(fx(FIELD_LENGTH / 2), fy(FIELD_WIDTH));
  ctx.stroke();
  // Numbers along both sidelines, readable from that sideline.
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = (text: string, x: number, y: number, flip: boolean, size: number) => {
    ctx.save();
    ctx.translate(fx(x), fy(y));
    if (flip) ctx.rotate(Math.PI);
    ctx.font = `italic 600 ${size * PX}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  for (let x = 10; x < FIELD_LENGTH; x += 10) {
    label(String(x), x, FIELD_WIDTH - 5, false, 3.2);
    label(String(FIELD_LENGTH - x), x, 5, true, 3.2);
  }
  label('75', FIELD_LENGTH / 2, FIELD_WIDTH - 5, false, 4.2);
  label('75', FIELD_LENGTH / 2, 5, true, 4.2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function netTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.strokeStyle = 'rgba(20,20,20,0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function labelSprite(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const font = 'bold 56px -apple-system, Helvetica, Arial, sans-serif';
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 40;
  c.width = w;
  c.height = 84;
  ctx.font = font;
  ctx.fillStyle = 'rgba(10,20,30,0.7)';
  ctx.beginPath();
  ctx.roundRect(0, 0, w, 84, 24);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 20, 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true }));
  const h = 1.4;
  s.scale.set((h * w) / 84, h, 1);
  return s;
}

export interface FieldScene {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  setShadows: (on: boolean, renderer: THREE.WebGLRenderer) => void;
  dispose: () => void;
}

export function buildFieldScene(layout: Layout, library: BunkerType[], renderer: THREE.WebGLRenderer): FieldScene {
  const scene = new THREE.Scene();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x);
    return x;
  };

  // Afternoon sun: about 35 degrees up, coming from the south-west.
  const elevation = 35;
  const azimuth = 225;
  const phi = THREE.MathUtils.degToRad(90 - elevation);
  const theta = THREE.MathUtils.degToRad(azimuth);
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);

  const sky = new Sky();
  sky.scale.setScalar(4000);
  const u = sky.material.uniforms;
  u['turbidity'].value = 5;
  u['rayleigh'].value = 1.2;
  u['mieCoefficient'].value = 0.004;
  u['mieDirectionalG'].value = 0.8;
  u['sunPosition'].value.copy(sunDir);
  scene.add(sky);

  // Light the bunkers with the sky too, so colors look natural.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyScene = new THREE.Scene();
  const sky2 = new Sky();
  sky2.scale.setScalar(4000);
  for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) sky2.material.uniforms[k].value = u[k].value;
  sky2.material.uniforms['sunPosition'].value.copy(sunDir);
  skyScene.add(sky2);
  const env = pmrem.fromScene(skyScene);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.3;
  track(env);
  track(pmrem);

  const sun = new THREE.DirectionalLight(0xfff1dd, 1.9);
  sun.position.copy(sunDir).multiplyScalar(200);
  sun.target.position.set(0, 0, 0);
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -110;
  sc.right = 110;
  sc.top = 110;
  sc.bottom = -110;
  sc.near = 10;
  sc.far = 500;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x3a5a2a, 0.35));

  scene.fog = new THREE.Fog(0xc9d8e6, 350, 1800);

  // Ground: mown turf on the field, plainer grass around it.
  const outerTex = track(grassTexture(false));
  outerTex.repeat.set(60, 60);
  const outer = new THREE.Mesh(track(new THREE.PlaneGeometry(1200, 1200)), track(new THREE.MeshStandardMaterial({ map: outerTex, roughness: 1, color: 0xb8c8a8 })));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.02;
  outer.receiveShadow = true;
  scene.add(outer);

  // The field: mown turf with the 10 ft grid and numbers painted on, like the layout renders.
  const fieldTex = track(fieldTexture(renderer));
  const field = new THREE.Mesh(track(new THREE.PlaneGeometry(FIELD_LENGTH + FIELD_PAD * 2, FIELD_WIDTH + FIELD_PAD * 2)), track(new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.95 })));
  field.rotation.x = -Math.PI / 2;
  field.receiveShadow = true;
  scene.add(field);

  // Safety netting around the field on poles (placement is a guess: 10 ft outside the lines).
  const netTex = track(netTexture());
  const netH = 18;
  const gap = 10;
  const netMat = track(new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: 0x1d3a22 }));
  const poleMat = track(new THREE.MeshStandardMaterial({ color: 0x555a60, roughness: 0.6, metalness: 0.4 }));
  const poleGeo = track(new THREE.CylinderGeometry(0.2, 0.2, netH, 8));
  const W = FIELD_LENGTH + gap * 2;
  const D = FIELD_WIDTH + gap * 2;
  const sides: Array<[number, number, number, number]> = [
    [0, -D / 2, W, 0],
    [0, D / 2, W, 0],
    [-W / 2, 0, D, Math.PI / 2],
    [W / 2, 0, D, Math.PI / 2],
  ];
  for (const [x, z, len, ry] of sides) {
    const t = netTex.clone();
    t.needsUpdate = true;
    t.repeat.set(len / 1.5, netH / 1.5);
    track(t);
    const mat = netMat.clone();
    (mat as THREE.MeshBasicMaterial).map = t;
    track(mat);
    const net = new THREE.Mesh(track(new THREE.PlaneGeometry(len, netH)), mat);
    net.position.set(x, netH / 2, z);
    net.rotation.y = ry;
    scene.add(net);
    for (let s = -len / 2; s <= len / 2 + 0.01; s += 20) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(ry ? x : x + s, netH / 2, ry ? z + s : z);
      pole.castShadow = true;
      scene.add(pole);
    }
  }

  // Start bases at the back center of each end.
  const sb = typeById(library, 'startbase');
  if (sb) {
    for (const side of [0, 1]) {
      const x = side === 0 ? sb.width / 2 : FIELD_LENGTH - sb.width / 2;
      const m = placeBunker({ x, y: FIELD_WIDTH / 2, rot: 90, orientation: 'upright' }, sb);
      track(m.geometry);
      track(m.material as THREE.Material);
      scene.add(m);
    }
  }

  // The layout's bunkers. Same-shaped bunkers share one built shape.
  const cache: GeoCache = new Map();
  for (const b of layout.bunkers) {
    const t = typeById(library, b.typeId);
    if (!t) continue;
    const m = placeBunker(b, t, cache);
    scene.add(m);
    if (b.name?.trim()) {
      const s = labelSprite(b.name.trim());
      const top = m.geometry.boundingBox!.max.y;
      s.position.set(m.position.x, top + 1.6, m.position.z);
      track(s.material.map!);
      track(s.material);
      scene.add(s);
    }
  }

  cache.forEach((g) => track(g));

  const setShadows = (on: boolean, r: THREE.WebGLRenderer) => {
    r.shadowMap.enabled = on;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    sun.castShadow = on;
    scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!mat) return;
      (Array.isArray(mat) ? mat : [mat]).forEach((m) => (m.needsUpdate = true));
    });
  };

  return {
    scene,
    sun,
    setShadows,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      sky.geometry.dispose();
      sky.material.dispose();
      sky2.geometry.dispose();
      sky2.material.dispose();
    },
  };
}
