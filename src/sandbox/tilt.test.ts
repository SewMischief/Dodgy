// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AIM_GAIN, makeTilt } from './tilt.ts';

const DEG = Math.PI / 180;
/** What the phone reports when its screen is turned `yaw` (left +), pitched `pitch` (looking up +), and tipped `roll` (right edge down +), in degrees. */
function reading(yaw: number, pitch: number, roll: number, angle: number): [number, number, number] {
  // The screen, held up in front of you: x to its right, y to its top, z toward you. The world has z up, and you face north (y).
  const world = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), yaw * DEG)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (90 + pitch) * DEG))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -roll * DEG));
  // The phone itself is turned the other way from its screen.
  world.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle * DEG));
  const e = new THREE.Euler().setFromQuaternion(world, 'ZXY');
  return [e.z / DEG, e.x / DEG, e.y / DEG];
}
/** Moves the phone smoothly from one hold to another over half a second, and adds up what comes out. */
function move(from: number[], to: number[], angle: number) {
  const read = makeTilt();
  let yaw = 0;
  let pitch = 0;
  let lean = 0;
  for (let i = 0; i <= 30; i++) {
    const at = from.map((v, k) => v + ((to[k] - v) * i) / 30);
    const r = read(...reading(at[0], at[1], at[2], angle), angle, i * 16.7);
    yaw += r.yaw;
    pitch += r.pitch;
    lean = r.lean;
  }
  return { yaw: yaw / DEG, pitch: pitch / DEG, lean };
}
const near = (a: number, b: number, by = 1.5) => assert.ok(Math.abs(a - b) < by, `${a.toFixed(1)} is not ${b}`);

// Upright, and sideways either way. People hold a phone tipped back a bit, so the screen looks down 25°.
for (const angle of [0, 90, 270, -90]) {
  test(`turning the phone turns your aim the same way, screen at ${angle}°`, () => {
    const left = move([0, -25, 0], [20, -25, 0], angle);
    near(left.yaw, 20 * AIM_GAIN * Math.cos(25 * DEG));
    assert.equal(left.lean, 0);
    const up = move([0, -25, 0], [0, -5, 0], angle);
    near(up.pitch, 20 * AIM_GAIN);
    near(up.yaw, 0);
  });
  test(`tipping it like a steering wheel leans that way, and barely aims, screen at ${angle}°`, () => {
    const right = move([0, -25, 0], [0, -25, 25], angle);
    assert.equal(right.lean, 1);
    near(right.yaw, 0, 4);
    near(right.pitch, 0, 4);
    assert.equal(move([0, -25, 0], [0, -25, -25], angle).lean, -1);
    assert.equal(move([0, -25, 0], [0, -25, 5], angle).lean, 0);
  });
}

test('back to level stands you up, and a crooked hold at the start counts as level', () => {
  const read = makeTilt();
  const at = (roll: number, t: number) => read(...reading(0, -25, roll, 90), 90, t).lean;
  assert.equal(at(12, 0), 0);
  assert.equal(at(14, 20), 0);
  assert.equal(at(26, 40), 1);
  assert.equal(at(20, 60), 1);
  assert.equal(at(13, 80), 0);
});

test('turning the screen from upright to sideways starts over, with no jump', () => {
  const read = makeTilt();
  read(...reading(0, -25, 0, 0), 0, 0);
  assert.deepEqual(read(...reading(0, -25, 0, 90), 90, 20), { yaw: 0, pitch: 0, lean: 0 });
});
