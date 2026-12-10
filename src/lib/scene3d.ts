import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import type { BunkerType, Layout, Orientation, PlacedBunker } from './types';
import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import { NXL_BLUE, NXL_RED, sideProfile, trianglePts, typeById } from './library';

// 3D world: 1 unit = 1 foot. Field center at the origin. Field x -> world x, field y -> world z.
export const toWorld = (x: number, y: number) => new THREE.Vector3(x - FIELD_LENGTH / 2, 0, y - FIELD_WIDTH / 2);

const EDGE = 0.35; // how rounded the inflatable edges are, in feet

function latheCylinder(r: number, h: number): THREE.BufferGeometry {
  const e = Math.min(EDGE, r * 0.3, h * 0.3);
  // Cans have a soft domed top, like the renders.
  const dome = Math.min(r * 0.55, h * 0.3);
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  for (let i = 0; i <= 6; i++) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (i / 6);
    pts.push(new THREE.Vector2(r - e + Math.cos(a) * e, e + Math.sin(a) * e));
  }
  for (let i = 0; i <= 12; i++) {
    const a = (Math.PI / 2) * (i / 12);
    pts.push(new THREE.Vector2(Math.cos(a) * r, h - dome + Math.sin(a) * dome));
  }
  return new THREE.LatheGeometry(pts, 48);
}

function extrudeProfile(t: BunkerType): THREE.BufferGeometry {
  const prof = sideProfile(t);
  const bevel = Math.min(EDGE, t.width * 0.2);
  // Shrink the outline by the bevel so the finished size matches the library numbers.
  const cx = 0;
  const cy = t.height / 2;
  const sx = Math.max(0.2, (t.length - 2 * bevel) / t.length);
  const sy = Math.max(0.2, (t.height - 2 * bevel) / t.height);
  const shape = new THREE.Shape(prof.map(([x, h]) => new THREE.Vector2(cx + x * sx, cy + (h - cy) * sy)));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.1, t.width - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 6,
  });
  return geo;
}

function baseGeometry(t: BunkerType): THREE.BufferGeometry {
  switch (t.shape) {
    case 'cylinder':
      return latheCylinder(t.length / 2, t.height);
    case 'beam': {
      // A long tube with rounded ends.
      const r = Math.min(t.height, t.width) / 2;
      const g = new THREE.CapsuleGeometry(r, Math.max(0.1, t.length - 2 * r), 8, 24);
      g.rotateZ(Math.PI / 2);
      return g;
    }
    case 'wall': {
      // Low wall with three rounded bumps on top (guess from Goldy's photos).
      const base = t.height * 0.7;
      const parts: THREE.BufferGeometry[] = [];
      const body = new RoundedBoxGeometry(t.length, base, t.width, 4, Math.min(EDGE, t.width * 0.3)).toNonIndexed();
      body.translate(0, base / 2, 0);
      parts.push(body);
      const bw = t.length / 5;
      for (const x of [-t.length / 2 + bw * 0.9, 0, t.length / 2 - bw * 0.9]) {
        const bump = new RoundedBoxGeometry(bw, (t.height - base) * 2, t.width * 0.9, 4, Math.min(0.4, bw * 0.3)).toNonIndexed();
        bump.translate(x, t.height - (t.height - base), 0);
        parts.push(bump);
      }
      const g = mergeGeometries(parts)!;
      parts.forEach((p) => p.dispose());
      return g;
    }
    case 'box':
    case 'startbase':
      // Cakes are puffy, so they get rounder edges.
      return new RoundedBoxGeometry(t.length, t.height, t.width, 5, Math.min(t.id.includes('cake') ? 0.6 : EDGE, t.height * 0.3, t.width * 0.3));
    case 'wing':
    case 'giantwedge':
      return extrudeProfile(t);
    case 'triangle': {
      // Three-sided pyramid with the peak over the middle (from the maker chart photo).
      const p = trianglePts(t);
      const a = new THREE.Vector3(p[0], 0, p[1]);
      const b = new THREE.Vector3(p[2], 0, p[3]);
      const c = new THREE.Vector3(p[4], 0, p[5]);
      const top = new THREE.Vector3(0, t.height, 0);
      const tris = [a, b, c, a, top, b, b, top, c, c, top, a];
      const g = new THREE.BufferGeometry().setFromPoints(tris);
      g.computeVertexNormals();
      return g;
    }
    case 'triprism': {
      // Rounded three-sided column (tall cake photo).
      const p = trianglePts(t);
      const bevel = Math.min(0.45, t.width * 0.15);
      const k = 1 - (bevel * 2.2) / t.width;
      const shape = new THREE.Shape([0, 2, 4].map((i) => new THREE.Vector2(p[i] * k, -p[i + 1] * k)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.1, t.height - 2 * bevel), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4 });
      g.rotateX(-Math.PI / 2);
      return g;
    }
    case 'pyramid': {
      const base = t.length / Math.SQRT2;
      const top = (t.topSize ?? t.length * 0.5) / Math.SQRT2;
      const g = new THREE.CylinderGeometry(top, base, t.height, 4, 10).toNonIndexed();
      g.rotateY(Math.PI / 4);
      g.computeVertexNormals();
      return g;
    }
    case 'plus': {
      const a = t.width / 2;
      const b = t.length / 2;
      const bevel = 0.3;
      const pts = [-a, -b, a, -b, a, -a, b, -a, b, a, a, a, a, b, -a, b, -a, a, -b, a, -b, -a, -a, -a];
      const shape = new THREE.Shape();
      for (let i = 0; i < pts.length; i += 2) {
        const x = pts[i] * ((b - bevel) / b);
        const y = pts[i + 1] * ((b - bevel) / b);
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.1, t.height - 2 * bevel), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
      g.rotateX(-Math.PI / 2);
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

/** Paints the bunker red with a blue top, face by face, like the NXL renders. */
function paint(g: THREE.BufferGeometry, t: BunkerType, o: Orientation): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  const pos = geo.getAttribute('position');
  const n = pos.count;
  const colors = new Float32Array(n * 3);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const H = bb.max.y - bb.min.y;
  const capY = bb.max.y - Math.min(0.9, H * 0.16);
  for (let i = 0; i < n; i += 3) {
    let c = RED;
    const ys = [pos.getY(i), pos.getY(i + 1), pos.getY(i + 2)];
    const xs = [pos.getX(i), pos.getX(i + 1), pos.getX(i + 2)];
    const cy = (ys[0] + ys[1] + ys[2]) / 3;
    if (t.shape === 'startbase') c = WHITE;
    else if (t.shape === 'beam') {
      const cx = (xs[0] + xs[1] + xs[2]) / 3;
      if (Math.abs(cx) > t.length / 2 - t.height * 0.35) c = BLUE;
    } else if (t.shape === 'triangle') {
      // One blue face on doritos.
      if (i >= 3 && i < 6) c = BLUE;
    } else if (o === 'upright' && Math.min(...ys) >= capY - 1e-6) c = BLUE;
    else if (o !== 'upright' && cy >= capY) c = BLUE;
    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = c.r;
      colors[(i + k) * 3 + 1] = c.g;
      colors[(i + k) * 3 + 2] = c.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function bunkerMaterial(): THREE.Material {
  // Inflatable vinyl: fairly smooth with a soft sheen.
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, envMapIntensity: 0.5 });
}

export function placeBunker(b: Pick<PlacedBunker, 'x' | 'y' | 'rot' | 'orientation' | 'flip'>, t: BunkerType): THREE.Mesh {
  const mesh = new THREE.Mesh(paint(bunkerGeometry(t, b.orientation), t, b.orientation), bunkerMaterial());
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

  // The layout's bunkers.
  for (const b of layout.bunkers) {
    const t = typeById(library, b.typeId);
    if (!t) continue;
    const m = placeBunker(b, t);
    track(m.geometry);
    track(m.material as THREE.Material);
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
