// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { landing } from './landing.ts';
import { BALL_SPEED, aimElevation, heightAt } from './shot.ts';

const gun = { x: 0, y: 5, z: 0 };
const open = () => -1;
const shoot = (elev: number, vz = 0) => ({ x: Math.cos(elev) * BALL_SPEED, y: Math.sin(elev) * BALL_SPEED, z: vz });
const person = (x: number, z: number, vz = 0) => ({ c: { ax: x, ay: 0.6, az: z, bx: x, by: 5.7, bz: z, r: 0.85 }, vx: 0, vz });

test('the dot flies the same path as the paint', () => {
  const e = aimElevation(80, -1);
  const l = landing(gun, shoot(e), open, [], 80);
  assert.equal(l.on, 'air');
  assert.ok(Math.abs(l.y - gun.y - heightAt(e, l.dist)) < 0.1, `${l.y}`);
});

test('running sideways carries the paint: about 3 ft at 50 ft, at a 19 ft/s run', () => {
  const l = landing(gun, shoot(aimElevation(50, -1), 19), open, [], 50);
  assert.ok(l.z > 2.8 && l.z < 3.8, `${l.z.toFixed(2)} ft`);
});

test('someone standing gets hit, and a bunker in front of them stops it', () => {
  const v = shoot(aimElevation(60, -1));
  assert.equal(landing(gun, v, open, [person(60, 0)], 62).on, 'opp');
  const bunker = (a: { x: number }, b: { x: number }) => (a.x < 30 && b.x >= 30 ? (30 - a.x) / (b.x - a.x) : -1);
  const l = landing(gun, v, bunker, [person(60, 0)], 62);
  assert.equal(l.on, 'solid');
  assert.ok(Math.abs(l.x - 30) < 0.01);
});

test('a runner is where they will be: aim at them and it misses, lead them and it hits', () => {
  const v = shoot(aimElevation(60, -1));
  assert.notEqual(landing(gun, v, open, [person(60, 0, 19)], 62).on, 'opp');
  assert.equal(landing(gun, v, open, [person(60, -4.8, 19)], 62).on, 'opp');
});

test('a shot into the dirt lands on the ground', () => {
  const l = landing(gun, shoot(-0.1), open, [], 200);
  assert.equal(l.on, 'solid');
  assert.ok(Math.abs(l.y) < 1e-6);
});
