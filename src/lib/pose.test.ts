import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EYE_HIGH, EYE_LOW, eyeFor, myEye, nudgeEye, POSE_CYCLE } from './pose.ts';

test('viewing heights follow your height until you set your own, one pose at a time', () => {
  for (const p of POSE_CYCLE) assert.equal(myEye(6, p), eyeFor(6, p));
  const own = nudgeEye(6, 'kneeling', undefined, 1);
  assert.equal(Math.round(own.kneeling! * 12), Math.round(eyeFor(6, 'kneeling') * 12) + 1);
  assert.equal(myEye(6.5, 'kneeling', own), own.kneeling);
  assert.equal(myEye(6.5, 'crouch', own), eyeFor(6.5, 'crouch'));
});

test('a height moves in whole inches and stops at its limits', () => {
  let own = nudgeEye(6, 'prone', undefined, 0);
  for (let i = 0; i < 100; i++) own = nudgeEye(6, 'prone', own, -1);
  assert.equal(own.prone, EYE_LOW);
  for (let i = 0; i < 200; i++) own = nudgeEye(6, 'prone', own, 1);
  assert.equal(own.prone, EYE_HIGH);
});
