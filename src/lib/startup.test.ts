import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runStartup, withFlags, type StartupStep } from './startup.ts';
import type { Settings } from './types.ts';

const start = () => ({ settings: { seeded: ['old'] } as Settings, library: [] });
const saver = () => {
  const saved: Settings[] = [];
  return { saved, save: { settings: (s: Settings) => saved.push(s), library: () => {} } };
};

test('a step that fails does not stop the rest, and says which one', async () => {
  const ran: string[] = [];
  const steps: StartupStep[] = [
    { label: 'One', once: 'one', run: () => void ran.push('one') },
    { label: 'Two', once: 'two', run: () => { throw new Error('boom'); } },
    { label: 'Three', once: 'three', run: () => void ran.push('three') },
  ];
  const { save } = saver();
  const r = await runStartup(steps, start(), save);
  assert.deepEqual(ran, ['one', 'three']);
  assert.deepEqual(r.failed, ['Two']);
  assert.deepEqual(r.settings.seeded, ['old', 'one', 'three'], 'a failed step is not marked done, so it tries again');
});

test('a step that already ran is skipped, and so is one whose earlier step failed', async () => {
  const ran: string[] = [];
  const steps: StartupStep[] = [
    { label: 'Old', once: 'old', run: () => void ran.push('old') },
    { label: 'Base', once: 'base', run: async () => { throw new Error('no'); } },
    { label: 'Needs base', once: 'needs', after: ['base'], run: () => void ran.push('needs') },
    { label: 'Off', once: 'off', when: () => false, run: () => void ran.push('off') },
  ];
  const r = await runStartup(steps, start(), saver().save);
  assert.deepEqual(ran, []);
  assert.deepEqual(r.failed, ['Base']);
});

test('settings are saved after each step that changes them, and not otherwise', async () => {
  const { saved, save } = saver();
  const steps: StartupStep[] = [
    { label: 'Check', run: () => {} },
    { label: 'Flag', once: 'a', run: ({ settings }) => ({ settings: withFlags(settings, [], ['old']) }) },
  ];
  const r = await runStartup(steps, start(), save);
  assert.equal(saved.length, 1);
  assert.deepEqual(r.settings.seeded, ['a']);
});

test('a step that throws before it is async still counts as failed, not a crash', async () => {
  const r = await runStartup([{ label: 'Sync throw', run: () => { throw new TypeError('x'); } }], start(), saver().save);
  assert.deepEqual(r.failed, ['Sync throw']);
});

test('an extra that couldn’t download says nothing and tries again, but one that broke still says so', async () => {
  const fail = (e: Error, extra?: boolean): StartupStep => ({ label: 'Photos', once: 'photos', extra, run: () => { throw e; } });
  const words = ['Failed to fetch dynamically imported module: https://x/a.js', 'Importing a module script failed.', 'error loading dynamically imported module: https://x/a.js'];
  for (const w of words) {
    const r = await runStartup([fail(new TypeError(w), true)], start(), saver().save);
    assert.deepEqual([r.failed, r.settings.seeded], [[], ['old']], w);
    assert.deepEqual((await runStartup([fail(new TypeError(w))], start(), saver().save)).failed, ['Photos'], 'not an extra');
  }
  assert.deepEqual((await runStartup([fail(new Error('Full'), true)], start(), saver().save)).failed, ['Photos']);
});
