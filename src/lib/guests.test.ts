import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOLD_MS, NAMES, REFUSALS, TELL_MAX, isOpen, letIn, refusal, tellRefused, whoIs } from './guests.ts';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

test('Dodgy stays locked until the logo is held for 3 full seconds, then stays open on that device', () => {
  assert.equal(HOLD_MS, 3_000);
  const s = mem();
  assert.equal(isOpen(s), false);
  letIn(s);
  assert.equal(isOpen(s), true);
});

test('a name saved by the old guest list does not open Dodgy', () => {
  const s = mem();
  s.setItem('dodgy:guest', JSON.stringify({ key: 'abc123', name: 'Goldy' }));
  assert.equal(isOpen(s), false);
  s.setItem('dodgy:guest', 'not json');
  assert.equal(isOpen(s), false);
});

test('each try at a name gets the next funny refusal, going round the list', () => {
  assert.equal(refusal(0), REFUSALS[0]);
  assert.equal(refusal(1), REFUSALS[1]);
  assert.equal(refusal(REFUSALS.length), REFUSALS[0]);
  assert.equal(new Set(REFUSALS).size, REFUSALS.length);
});

test('every Uprising player, coach, and staff name opens Dodgy and stays open on that device', () => {
  assert.ok(NAMES.includes('Graham Arnold') && NAMES.includes('Tyler Michaud') && NAMES.includes('Don Buckner'));
  for (const n of NAMES) {
    assert.equal(whoIs(`  ${n.toUpperCase().replace(' ', '  ')} `), n);
    const s = mem();
    letIn(s, n);
    assert.equal(isOpen(s, false), true);
  }
});

test('a first or last name works when only one person has it, and nobody else gets in', () => {
  assert.equal(whoIs('schroeder'), 'Nathan Schroeder');
  assert.equal(whoIs('Jimmy'), undefined);
  assert.equal(whoIs('Bart Yachimec'), undefined);
  assert.equal(whoIs(' '), undefined);
});

test('a name off the team opens Dodgy only while anyone may come in', () => {
  const s = mem();
  letIn(s, 'Someone Else');
  assert.equal(isOpen(s, true), true);
  assert.equal(isOpen(s, false), false);
});

test('a refused name is emailed once a day from a device, different names all are, up to the daily cap', () => {
  const s = mem();
  assert.equal(tellRefused(s, 'Bart', 'Mon'), true);
  for (let i = 0; i < 8; i++) assert.equal(tellRefused(s, ' bart ', 'Mon'), false);
  for (let i = 1; i < TELL_MAX; i++) assert.equal(tellRefused(s, `Name ${i}`, 'Mon'), true);
  assert.equal(tellRefused(s, 'One more', 'Mon'), false);
  assert.equal(tellRefused(s, 'Bart', 'Tue'), true);
  s.setItem('dodgy:refused', 'not json');
  assert.equal(tellRefused(s, 'Bart', 'Tue'), true);
});
