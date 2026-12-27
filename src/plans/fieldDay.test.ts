import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('Field Day never ships team plans, and teammates’ plans stay out of your own lists', () => {
  assert.match(read('../sandbox/SandboxScreen.tsx'), /const PlanBar = import\.meta\.env\.MODE === 'field' \? null : lazy/);
  assert.match(read('../components/DodgyMenu.tsx'), /const PlanNews = import\.meta\.env\.MODE === 'field' \? null : lazy/);
  assert.doesNotMatch(read('../field/FieldApp.tsx'), /onPlans|plans[/:]|watchPlans/, 'so there only a new version turns the face red');
  assert.match(read('../lib/store.ts'), /export const listLayouts = async \(\) => \(await listAll\(\)\)\.filter\(\(l\) => !isTeamCopy\(l\.id\)\)/);
});
