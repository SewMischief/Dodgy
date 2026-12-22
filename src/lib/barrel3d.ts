import * as THREE from 'three';
import { uiFont } from './font';
import { CONE_EDGE, CONE_MID } from './laneLook';
import { toWorld } from './scene3d';
import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import { RIM, STEP, widthAt, type BarrelShots, type Path } from '../physics/barrel';

/** Where the barrel stands on the field and which way it points (0 = toward +x), like an opp. */
export interface BarrelSpot {
  x: number;
  y: number;
  dir: number;
}
/** What the shots did: how many balls each thing stopped. */
export interface BarrelHits {
  bunkers: number;
  ground: number;
}
/**
 * The barrel simulator on the 3D field: the barrel on its stand, the white middle shot, the red edges 95 of 100 balls
 * stay inside, and a splat where each ball lands. Bunkers and the nets stop paint. Built only when something changes.
 */
export interface Barrel3d {
  set: (at: BarrelSpot & { height: number; tilt: number }, shots: BarrelShots, bunkers: THREE.Object3D[]) => BarrelHits;
  clear: () => void;
}

/** The nets: 10 ft outside the lines, 18 ft tall (scene3d). */
const NET_X = FIELD_LENGTH / 2 + 10, NET_Z = FIELD_WIDTH / 2 + 10, NET_H = 18;

function label(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 72;
  const x = c.getContext('2d')!;
  x.fillStyle = '#111c';
  x.roundRect(2, 2, 316, 68, 34);
  x.fill();
  x.fillStyle = '#fff';
  x.font = `800 34px ${uiFont()}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 160, 38, 296);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false }));
  // The same size on screen near or far.
  s.material.sizeAttenuation = false;
  s.scale.set(0.2, 0.045, 1);
  s.renderOrder = 12;
  return s;
}

export function makeBarrel3d(scene: THREE.Scene): Barrel3d {
  let group: THREE.Group | null = null;
  const clear = () => {
    if (!group) return;
    scene.remove(group);
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!(o as THREE.Sprite).isSprite) m.geometry?.dispose();
      const mat = m.material as THREE.MeshBasicMaterial | undefined;
      mat?.map?.dispose();
      mat?.dispose();
    });
    group = null;
  };

  const set: Barrel3d['set'] = (at, shots, bunkers) => {
    clear();
    const g = (group = new THREE.Group());
    scene.add(g);
    const p0 = toWorld(at.x, at.y);
    const a = (at.dir * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
    const place = ([x, y, z]: Path[number]) => new THREE.Vector3(p0.x + x * ca - z * sa, y, p0.z + x * sa + z * ca);
    const boxes = bunkers.map((m) => ({ m, box: new THREE.Box3().setFromObject(m) }));
    const ray = new THREE.Raycaster();
    const dir = new THREE.Vector3();
    const step = new THREE.Box3();
    /** A path on the field, cut where a bunker, a net, or the ground stops it. */
    const cut = (path: Path) => {
      const pts = path.map(place);
      const near = boxes.filter((b) => b.box.intersectsBox(new THREE.Box3().setFromPoints(pts)));
      const out = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i - 1], q = pts[i];
        dir.subVectors(q, p);
        const len = dir.length();
        if (len < 1e-6) continue;
        ray.set(p, dir.divideScalar(len));
        ray.far = len;
        // Only the bunkers this step passes: a ray on its own checks every triangle of everything farther down the line.
        step.makeEmpty().expandByPoint(p).expandByPoint(q);
        const here = near.filter((b) => b.box.intersectsBox(step)).map((b) => b.m);
        const hit = here.length ? ray.intersectObjects(here, false)[0] : undefined;
        if (hit) return out.push(hit.point.clone()), { pts: out, stop: 'bunker' as const };
        if (q.y <= 0) {
          const f = p.y / Math.max(1e-6, p.y - q.y);
          return out.push(p.clone().lerp(q, f)), { pts: out, stop: 'ground' as const };
        }
        if ((Math.abs(q.x) > NET_X || Math.abs(q.z) > NET_Z) && q.y < NET_H) return out.push(q), { pts: out, stop: 'net' as const };
        out.push(q);
      }
      return { pts: out, stop: 'ground' as const };
    };

    // The stand and the barrel (14 inches long, drawn 3 ft long so it reads from across the field).
    const dark = () => new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.5 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, at.height, 8), dark());
    post.position.set(p0.x, at.height / 2, p0.z);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 3, 12), dark());
    const el = (at.tilt * Math.PI) / 180;
    const aim = new THREE.Vector3(Math.cos(el) * ca, Math.sin(el), Math.cos(el) * sa);
    tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim);
    tube.position.set(p0.x, at.height, p0.z).addScaledVector(aim, -1.2);
    g.add(post, tube);

    // The red skin: only the parts of the cone still in the air.
    const rims = shots.rim.map((r) => cut(r).pts);
    const pos: number[] = [];
    const v = (p: THREE.Vector3) => pos.push(p.x, p.y, p.z);
    for (let r = 0; r < RIM; r++) {
      const A = rims[r], B = rims[(r + 1) % RIM];
      for (let k = 1; k < Math.min(A.length, B.length); k++) v(A[k - 1]), v(A[k]), v(B[k - 1]), v(B[k - 1]), v(A[k]), v(B[k]);
    }
    const skin = new THREE.BufferGeometry();
    skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const skinMesh = new THREE.Mesh(skin, new THREE.MeshBasicMaterial({ color: CONE_EDGE, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }));
    skinMesh.renderOrder = 3;
    g.add(skinMesh);
    const line = (pts: THREE.Vector3[], color: string, radius: number) => {
      if (pts.length > 1) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, radius, 6, false), new THREE.MeshBasicMaterial({ color })));
    };
    line(rims[0], CONE_EDGE, 0.045);
    line(rims[RIM / 2], CONE_EDGE, 0.045);
    const mid = cut(shots.center).pts;
    line(mid, CONE_MID, 0.045);
    // How wide it is at 50 and 100 ft, while the middle shot is still flying there.
    for (const ft of [50, 100]) {
      const k = Math.round(ft / STEP), wide = widthAt(shots, ft);
      if (k >= mid.length - 1 || !wide) continue;
      const s = label(`${ft} ft: ${wide.toFixed(1)} ft wide`);
      s.position.copy(mid[k]);
      // One under the cone and one over it, so they never cover each other or the shots.
      s.center.set(0.5, ft === 50 ? 2.2 : -1.2);
      g.add(s);
    }

    // Every ball, where it stops: yellow on a bunker, orange on the ground.
    const hits: BarrelHits = { bunkers: 0, ground: 0 };
    const spots = shots.balls.map(cut);
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), spots.length);
    dots.frustumCulled = false;
    const m4 = new THREE.Matrix4(), yellow = new THREE.Color('#ffe21a'), orange = new THREE.Color('#ff8a1f');
    spots.forEach((s, i) => {
      const end = s.pts[s.pts.length - 1];
      dots.setMatrixAt(i, m4.makeTranslation(end.x, Math.max(0.08, end.y), end.z));
      dots.setColorAt(i, s.stop === 'bunker' ? yellow : orange);
      if (s.stop === 'bunker') hits.bunkers++;
      else hits.ground++;
    });
    g.add(dots);
    return hits;
  };
  return { set, clear };
}
