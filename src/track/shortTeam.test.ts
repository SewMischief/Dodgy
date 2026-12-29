import { test } from 'node:test';
import assert from 'node:assert/strict';
import { practiceTour } from './liveGame.ts';
import { shortTeam } from './shortTeam.ts';

test('the practice game’s pretend team is never just "team"', () => {
  const [, them] = practiceTour(undefined, 1).teams;
  assert.equal(shortTeam(them.name), 'Practice');
});

test('real teams go by the last word, or the last two when it’s a short one', () => {
  const names = { 'Seattle Uprising': 'Uprising', 'Houston Heat': 'Heat', 'San Diego Dynasty': 'Dynasty', 'New York Xtreme': 'Xtreme', 'Red Legion': 'Legion', 'Los Angeles Iron Men': 'Iron Men', Impact: 'Impact', 'Virst Factory Team': 'Factory Team', 'Papeletto Team': 'Papeletto' };
  assert.deepEqual(Object.keys(names).map(shortTeam), Object.values(names));
});
