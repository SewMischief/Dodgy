import * as THREE from 'three';
import { uiFont } from './font';
import { CONE_EDGE, CONE_MID, SIM_HIT } from './laneLook';
import { MUZZLE, STANCE, TEAM_BLUE, TEAM_RED, disposeFigure, makeFigure, poseAt, type Pose } from './figure3d';
import { toWorld } from './scene3d';
import { FIELD_LENGTH, FIELD_WIDTH } from './types';
import { RIM, STEP, crossesTarget, widthAt, type Path, type ShotSim, type SimHits, type SimShots } from '../physics/shotSim';

/**
 * The shot simulator on the 3D field: the shooter, the target player, the white middle shot, the red edges 95 of 100 balls
 * stay inside, and a splat where each ball ends up. Bunkers and the nets stop paint. Built only when something changes.
 */
export interface ShotSim3d {
  set: (at: ShotSim & { tilt: number; dir: number; dist: number }, shots: SimShots, bunkers: THREE.Object3D[]) => SimHits;
  clear: () => void;
  /** Clears it for good, with the materials and labels it keeps between changes. */
  dispose: () => void;
}

/** The nets: 10 ft outside the lines, 18 ft tall (scene3d). */
const NET_X = FIELD_LENGTH / 2 + 10, NET_Z = FIELD_WIDTH / 2 + 10, NET_H = 18;

function label(): { sprite: THREE.Sprite; say: (text: string) => void } {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 72;
  const x = c.getContext('2d')!;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false }));
  // The same size on screen near or far.
  s.material.sizeAttenuation = false;
  s.scale.set(0.2, 0.045, 1);
  s.renderOrder = 12;
  const say = (text: string) => {
    x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = '#111c';
    x.beginPath();
    x.roundRect(2, 2, 316, 68, 34);
    x.fill();
    x.fillStyle = '#fff';
    x.font = `800 34px ${uiFont()}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text, 160, 38, 296);
    t.needsUpdate = true;
  };
  return { sprite: s, say };
}

export function makeShotSim3d(scene: THREE.Scene): ShotSim3d {
  let group: THREE.Group | null = null;
  // Made once and kept: with new materials for every change, the graphics chip built all their programs again at each step of a drag.
  const flat = (color: string, over = false) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false, depthTest: !over });
  const mats = {
    footStart: flat('#ffffff'),
    footTarget: flat(CONE_EDGE),
    // On top of a bunker it touches, so it never sinks into it.
    ringWhite: flat('#ffffff', true),
    ringRed: flat(CONE_EDGE, true),
    skin: new THREE.MeshBasicMaterial({ color: CONE_EDGE, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }),
    edge: new THREE.MeshBasicMaterial({ color: CONE_EDGE }),
    mid: new THREE.MeshBasicMaterial({ color: CONE_MID }),
    dots: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  };
  const labels = [50, 100].map((ft) => ({ ft, ...label() }));
  // The two players are kept too, and made again only for a new stance.
  const players = new Map<string, { pose: Pose; fig: THREE.Group }>();
  const player = (who: string, pose: Pose, color: number) => {
    const had = players.get(who);
    if (had?.pose === pose) return had.fig;
    if (had) disposeFigure(had.fig);
    const fig = makeFigure(6, pose, color);
    // No shadow, so a drag never redraws the shadow map.
    fig.traverse((o) => (o.castShadow = false));
    players.set(who, { pose, fig });
    return fig;
  };
  const clear = () => {
    if (!group) return;
    scene.remove(group);
    for (const { fig } of players.values()) fig.removeFromParent();
    group.traverse((o) => {
      if ((o as THREE.Sprite).isSprite) return;
      (o as THREE.Mesh).geometry?.dispose();
      (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose();
    });
    group = null;
  };
  const dispose = () => {
    clear();
    for (const { fig } of players.values()) disposeFigure(fig);
    for (const m of Object.values(mats)) m.dispose();
    for (const { sprite } of labels) {
      sprite.material.map?.dispose();
      sprite.material.dispose();
    }
  };

  const set: ShotSim3d['set'] = (at, shots, bunkers) => {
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
        if (hit) return out.push(hit.point.clone()), out;
        if (q.y <= 0) {
          const f = p.y / Math.max(1e-6, p.y - q.y);
          return out.push(p.clone().lerp(q, f)), out;
        }
        if ((Math.abs(q.x) > NET_X || Math.abs(q.z) > NET_Z) && q.y < NET_H) return out.push(q), out;
        out.push(q);
      }
      return out;
    };

    // The shooter, in the stance that holds a marker at this height, sized a little so the barrel tip is right on it.
    const stance = poseAt(at.height, 'gun');
    const tip = new THREE.Vector3(...STANCE[stance].gun).add(new THREE.Vector3(...MUZZLE));
    const size = THREE.MathUtils.clamp(at.height / tip.y, 0.88, 1.12);
    const shooter = player('shooter', stance, TEAM_BLUE);
    shooter.scale.setScalar(size);
    shooter.rotation.y = -a;
    shooter.position.copy(p0).sub(tip.multiplyScalar(size).setY(0).applyAxisAngle(new THREE.Vector3(0, 1, 0), -a));
    // The player being shot at, facing back.
    const them = player('target', poseAt(at.th, 'chest'), TEAM_RED);
    them.rotation.y = Math.PI - a;
    g.add(shooter, them);

    // The target: a ring on them that faces the shooter. The circles on the ground are what you drag.
    const t0 = toWorld(at.tx, at.ty);
    them.position.set(t0.x, 0, t0.z);
    for (const [p, mat] of [[p0, mats.footStart], [t0, mats.footTarget]] as const) {
      const foot = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.15, 28).rotateX(-Math.PI / 2), mat);
      foot.position.set(p.x, 0.07, p.z);
      g.add(foot);
    }
    for (const [r0, r1, mat] of [[0, 0.18, mats.ringRed], [0.18, 0.42, mats.ringWhite], [0.42, 0.65, mats.ringRed]] as const) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 24), mat);
      ring.renderOrder = 11;
      ring.position.set(t0.x, at.th, t0.z);
      ring.lookAt(p0.x, at.th, p0.z);
      g.add(ring);
    }

    // The red skin: only the parts of the cone still in the air.
    const rims = shots.rim.map((r) => cut(r));
    const pos: number[] = [];
    const v = (p: THREE.Vector3) => pos.push(p.x, p.y, p.z);
    for (let r = 0; r < RIM; r++) {
      const A = rims[r], B = rims[(r + 1) % RIM];
      for (let k = 1; k < Math.min(A.length, B.length); k++) v(A[k - 1]), v(A[k]), v(B[k - 1]), v(B[k - 1]), v(A[k]), v(B[k]);
    }
    const skin = new THREE.BufferGeometry();
    skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const skinMesh = new THREE.Mesh(skin, mats.skin);
    skinMesh.renderOrder = 3;
    g.add(skinMesh);
    const line = (pts: THREE.Vector3[], mat: THREE.Material, radius: number) => {
      if (pts.length > 1) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, radius, 6, false), mat));
    };
    line(rims[0], mats.edge, 0.09);
    line(rims[RIM / 2], mats.edge, 0.09);
    const mid = cut(shots.center);
    line(mid, mats.mid, 0.08);
    // How wide it is at 50 and 100 ft, while the middle shot is still flying there.
    for (const { ft, sprite, say } of labels) {
      const k = Math.round(ft / STEP), wide = widthAt(shots, ft);
      if (k >= mid.length - 1 || !wide) continue;
      say(`${ft} ft: ${wide.toFixed(1)} ft wide`);
      sprite.position.copy(mid[k]);
      // One under the cone and one over it, so they never cover each other or the shots.
      sprite.center.set(0.5, ft === 50 ? 2.2 : -1.2);
      g.add(sprite);
    }

    // Every ball: yellow where it hits the target, orange where something else stops it.
    const hits: SimHits = { hit: 0, of: shots.balls.length };
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 8, 6), mats.dots, hits.of);
    dots.frustumCulled = false;
    const m4 = new THREE.Matrix4(), yellow = new THREE.Color(SIM_HIT), orange = new THREE.Color('#ff8a1f');
    shots.balls.forEach((ball, i) => {
      const pts = cut(ball);
      let end = pts[pts.length - 1];
      const on = crossesTarget(ball, (end.x - p0.x) * ca + (end.z - p0.z) * sa, at.dist, at.th);
      if (on) {
        end = place([at.dist, ...on]);
        hits.hit++;
      }
      dots.setMatrixAt(i, m4.makeTranslation(end.x, Math.max(0.08, end.y), end.z));
      dots.setColorAt(i, on ? yellow : orange);
    });
    g.add(dots);
    return hits;
  };
  return { set, clear, dispose };
}
