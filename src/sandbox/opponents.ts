// Computer opponents for Play (Goldy, Dec 12: a switch inside Play, kept very light).
// They break out from the far start box to bunkers on their half, hide, peek out, and shoot back. No path-finding
// library: they run straight and slide around bunkers, which is plenty on a paintball layout. After a few peeks, one at
// a time, they bump up to a free bunker closer to you while the others keep shooting.
// This file loads only when opponents are switched on.
import * as THREE from 'three';
import type { Solid } from '../lib/collide';
import { pushOut } from '../lib/collide';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import type { Avatar, AvatarKit } from './avatar';
import { pickBump } from './bump';
import type { Pose } from './move';
import { rayDist, type Outline } from './play';
import type { Mover } from './landing';
import { BODY_R, aimElevation, bodyTop, gauss } from './shot';

export interface OppWorld {
  scene: THREE.Scene;
  kit: AvatarKit;
  heightFt: number;
  /** Bunker outlines and solids (field feet). */
  shapes: Outline[];
  solids: Solid[];
  /** Fires one ball for opponent `who` (scene feet). */
  fire: (from: THREE.Vector3, dir: THREE.Vector3, who: number) => void;
  /** Where you are (field feet), your chest height, and how fast you're going. */
  player: () => { x: number; y: number; chest: number; speed: number };
  /** How deep the start boxes are (feet): opponents start just in front of theirs. */
  boxDepth: number;
}

type Phase = 'run' | 'hide' | 'peek' | 'out';

interface Opp {
  av: Avatar;
  x: number;
  y: number;
  vx: number;
  vy: number;
  bunker: number;
  /** Where to hide (behind the bunker from you) and where to peek from. */
  hx: number;
  hy: number;
  px: number;
  py: number;
  phase: Phase;
  timer: number;
  /** Seconds left before the first shot of a peek (reaction time). */
  react: number;
  lastShot: number;
  pose: Pose;
  yaw: number;
  outT: number;
  /** Peeks left before they try to bump up. */
  peeks: number;
}

/** Purple, so they stand out from red and blue bunkers and from your blue player. */
const OPP_COLOR = 0x8b3fd9;
const RUN = 19;
const REPOSITION = 9;
const FIRE_RATE = 5;
/** How far off their aim is, radians (on top of the marker's own spread). Grows when you're moving. */
const AIM_ERR = 0.018;
const GUN = 4.2;
const GUN_CROUCH = 3;

/** Peeks from one bunker before bumping up: 2 to 4. */
const morePeeks = () => 2 + Math.floor(Math.random() * 3);

/** How far from a bunker's middle to its edge, going one way. */
function extent(o: Outline, dx: number, dy: number): number {
  if (o.r !== undefined) return o.r;
  // From the middle outward, the first edge crossed.
  const t = rayDist(o.cx, o.cy, dx, dy, -1, [o], false);
  return Number.isFinite(t) ? t : 3;
}

export function makeOpponents(w: OppWorld) {
  const opps: Opp[] = [];
  const gunAt = new THREE.Vector3();
  const dir = new THREE.Vector3();
  let clock = 0;

  /** Spots behind (and beside) bunker o, away from the player. */
  const spots = (o: Outline, me: { x: number; y: number }) => {
    let dx = o.cx - me.x;
    let dy = o.cy - me.y;
    const n = Math.hypot(dx, dy) || 1;
    dx /= n;
    dy /= n;
    const back = extent(o, dx, dy) + 1.6;
    const hx = o.cx + dx * back;
    const hy = o.cy + dy * back;
    // Peek to one side: whichever side has the shorter way around.
    const sx = -dy;
    const sy = dx;
    const right = extent(o, sx, sy);
    const left = extent(o, -sx, -sy);
    const side = right <= left ? 1 : -1;
    const out = (side > 0 ? right : left) + 1.3;
    return { hx, hy, px: o.cx + dx * (back - 1.2) + sx * side * out, py: o.cy + dy * (back - 1.2) + sy * side * out };
  };

  /** Can someone run straight from bunker a to bunker b? Checked along the middle and both shoulders. */
  const canRun = (a: number, b: number): boolean => {
    const A = w.shapes[a];
    const B = w.shapes[b];
    const d = Math.hypot(B.cx - A.cx, B.cy - A.cy);
    const dx = (B.cx - A.cx) / d;
    const dy = (B.cy - A.cy) / d;
    const others = w.shapes.filter((_, i) => i !== a && i !== b);
    return [0, 1.2, -1.2].every((k) => rayDist(A.cx - dy * k, A.cy + dx * k, dx, dy, 0, others, false) >= d);
  };

  /** Sends o running to a closer bunker, if nobody else is on the move and there is one. */
  const bump = (o: Opp, me: { x: number; y: number }): boolean => {
    if (opps.some((q) => q !== o && q.phase === 'run')) return false;
    const taken = opps.filter((q) => q !== o && q.phase !== 'out').map((q) => q.bunker);
    const next = pickBump(w.shapes, o.bunker, taken, me, canRun);
    if (next < 0) return false;
    o.bunker = next;
    Object.assign(o, spots(w.shapes[next], me));
    o.phase = 'run';
    o.timer = 6;
    return true;
  };

  const clear = () => {
    for (const o of opps) {
      w.scene.remove(o.av.group);
      o.av.dispose();
    }
    opps.length = 0;
  };

  return {
    /** New round: `count` opponents start in the start box on the far side from (px, py). */
    start(count: number, px: number) {
      clear();
      clock = 0;
      const end = px < FIELD_LENGTH / 2 ? FIELD_LENGTH : 0;
      const far = px < FIELD_LENGTH / 2 ? FIELD_LENGTH - w.boxDepth - 2 : w.boxDepth + 2;
      const half = (x: number) => (far > FIELD_LENGTH / 2 ? x > FIELD_LENGTH / 2 + 8 : x < FIELD_LENGTH / 2 - 8);
      // Bunkers on their half that hide a person (at least crouched), nearest first, spread across the field.
      const pool = w.shapes
        .map((o, i) => ({ o, i }))
        .filter(({ o }) => o.height >= 3.2 && half(o.cx))
      const picked: number[] = [];
      const lanes = [0.2, 0.8, 0.5, 0.35, 0.65].slice(0, count);
      for (const lane of lanes) {
        const want = lane * FIELD_WIDTH;
        let best = -1;
        let score = Infinity;
        for (const { o, i } of pool) {
          if (picked.includes(i)) continue;
          // Near the lane, and a real breakout run (about 40 ft from their end), with a little chance mixed in.
          const s = Math.abs(o.cy - want) + Math.abs(Math.abs(o.cx - end) - 40) * 0.5 + Math.random() * 12;
          if (s < score) {
            score = s;
            best = i;
          }
        }
        if (best >= 0) picked.push(best);
      }
      picked.forEach((b, k) => {
        const av = w.kit.make(w.heightFt, OPP_COLOR);
        av.group.visible = true;
        w.scene.add(av.group);
        const y = FIELD_WIDTH / 2 + (k - (picked.length - 1) / 2) * 3;
        opps.push({ av, x: far, y, vx: 0, vy: 0, bunker: b, hx: far, hy: y, px: far, py: y, phase: 'run', timer: 6, react: 0, lastShot: 0, pose: 'stand', yaw: 0, outT: 0, peeks: morePeeks() });
      });
      const me = w.player();
      for (const o of opps) Object.assign(o, spots(w.shapes[o.bunker], me));
      return opps.length;
    },

    /** Moves everyone on by dt seconds. Returns true while anything moved (the view needs drawing). */
    update(dt: number): boolean {
      if (!opps.length) return false;
      clock += dt;
      const me = w.player();
      let moved = false;
      for (const o of opps) {
        const sh = w.shapes[o.bunker];
        let goX = o.x;
        let goY = o.y;
        let speed = 0;
        if (o.phase === 'run') {
          goX = o.hx;
          goY = o.hy;
          speed = RUN;
          o.timer -= dt;
          if (Math.hypot(o.hx - o.x, o.hy - o.y) < 0.8 || o.timer <= 0) {
            o.phase = 'hide';
            o.timer = 1 + Math.random() * 1.5;
          }
        } else if (o.phase === 'hide') {
          goX = o.hx;
          goY = o.hy;
          speed = REPOSITION;
          o.timer -= dt;
          if (o.timer <= 0 && o.peeks <= 0) {
            o.peeks = morePeeks();
            if (bump(o, me)) moved = true;
          }
          if (o.phase === 'hide' && o.timer <= 0) {
            // Re-read where you are, then peek.
            Object.assign(o, spots(sh, me));
            o.peeks--;
            o.phase = 'peek';
            o.timer = 1 + Math.random() * 0.9;
            o.react = 0.3 + Math.random() * 0.35;
          }
        } else if (o.phase === 'peek') {
          // Short bunker: stand up behind it. Tall bunker: step out to the side.
          const tall = sh.height >= 5;
          goX = tall ? o.px : o.hx;
          goY = tall ? o.py : o.hy;
          speed = REPOSITION;
          o.timer -= dt;
          // Can they see you from here, at gun height?
          const ddx = me.x - o.x;
          const ddy = me.y - o.y;
          const dist = Math.hypot(ddx, ddy);
          const sees = dist > 1 && rayDist(o.x, o.y, ddx / dist, ddy / dist, GUN - 0.3, w.shapes, false) >= dist - 1.5;
          if (sees) {
            o.react -= dt;
            if (o.react <= 0 && clock - o.lastShot > 1 / FIRE_RATE && dist < 190) {
              o.lastShot = clock;
              // Their marker is at gun height, a little to the side.
              const yaw = Math.atan2(ddx, ddy);
              gunAt.set(o.x - FIELD_LENGTH / 2 + Math.cos(yaw) * 0.6, GUN, o.y - FIELD_WIDTH / 2 - Math.sin(yaw) * 0.6);
              const err = AIM_ERR * (1 + me.speed / 12);
              // Aim high enough that the ball's drop brings it onto you, like a real player.
              const elev = aimElevation(dist, me.chest - GUN) + gauss() * err;
              const az = Math.atan2(ddy, ddx) + gauss() * err;
              dir.set(Math.cos(elev) * Math.cos(az), Math.sin(elev), Math.cos(elev) * Math.sin(az));
              w.fire(gunAt, dir, opps.indexOf(o));
            }
          }
          if (o.timer <= 0) {
            o.phase = 'hide';
            o.timer = 1.1 + Math.random() * 1.8;
          }
        } else {
          o.outT += dt;
          // Out: arm up (the flinch), then walk off the field.
          if (o.outT > 0.8) {
            goX = o.x < FIELD_LENGTH / 2 ? -4 : FIELD_LENGTH + 4;
            goY = o.y;
            speed = 6;
          }
          if (o.outT > 6) o.av.group.visible = false;
        }
        // Move: straight toward the goal, sliding around bunkers.
        const gx = goX - o.x;
        const gy = goY - o.y;
        const gd = Math.hypot(gx, gy);
        const want = gd > 0.3 ? Math.min(speed, gd * 6) : 0;
        const tx = gd > 0 ? (gx / gd) * want : 0;
        const ty = gd > 0 ? (gy / gd) * want : 0;
        const k = Math.min(1, dt * 8);
        o.vx += (tx - o.vx) * k;
        o.vy += (ty - o.vy) * k;
        if (Math.hypot(o.vx, o.vy) > 0.05) {
          let [nx, ny] = [o.x + o.vx * dt, o.y + o.vy * dt];
          if (o.phase !== 'out') [nx, ny] = pushOut(nx, ny, 0, w.solids, 1.1);
          o.x = nx;
          o.y = ny;
          moved = true;
        }
        // Face you, except when running somewhere.
        const sp = Math.hypot(o.vx, o.vy);
        const faceX = o.phase === 'run' || o.phase === 'out' ? o.vx : me.x - o.x;
        const faceY = o.phase === 'run' || o.phase === 'out' ? o.vy : me.y - o.y;
        if (Math.hypot(faceX, faceY) > 0.1) o.yaw = Math.atan2(-faceX, -faceY);
        // Crouch while hiding behind anything shorter than a standing player.
        o.pose = o.phase === 'hide' && sh.height < 6 ? 'crouch' : o.phase === 'peek' && sh.height < 5 ? 'stand' : o.phase === 'hide' ? 'crouch' : 'stand';
        const g = o.av.group;
        g.position.set(o.x - FIELD_LENGTH / 2, 0, o.y - FIELD_WIDTH / 2);
        g.rotation.y = o.yaw;
        const pitch = o.phase === 'peek' ? Math.atan2(me.chest - GUN, Math.max(1, Math.hypot(me.x - o.x, me.y - o.y))) : -0.1;
        if (o.av.update(dt, { speed: sp, pose: o.pose, act: 'move', actT: 0, pitch, lean: 0 })) moved = true;
      }
      return moved;
    },

    /** Their bodies for hit tests (scene feet) and how fast they're moving, with each one's index. Out players can't be hit again. */
    bodies(): Array<Mover & { i: number }> {
      const out: Array<Mover & { i: number }> = [];
      opps.forEach((o, i) => {
        if (o.phase === 'out') return;
        const x = o.x - FIELD_LENGTH / 2;
        const z = o.y - FIELD_WIDTH / 2;
        const top = bodyTop(w.heightFt, o.pose === 'crouch');
        out.push({ i, c: { ax: x, ay: 0.6, az: z, bx: x, by: top, bz: z, r: BODY_R }, vx: o.vx, vz: o.vy });
      });
      return out;
    },

    /** One of them got hit: they're out. Returns how many are left. */
    knock(i: number): number {
      const o = opps[i];
      if (o && o.phase !== 'out') {
        o.phase = 'out';
        o.outT = 0;
        o.av.hit();
        o.av.tint(0x9a9a9a);
      }
      return opps.filter((x) => x.phase !== 'out').length;
    },

    left: () => opps.filter((x) => x.phase !== 'out').length,
    total: () => opps.length,
    clear,
  };
}

export type Opponents = ReturnType<typeof makeOpponents>;
