import { test } from 'node:test';
import assert from 'node:assert/strict';
import { refreshSite } from './refresh.ts';

const fake = (online: boolean, reachable: boolean) => {
  const did: string[] = [];
  return {
    did,
    deps: {
      online: () => online,
      reachable: async () => reachable,
      unregister: async () => did.push('unregister'),
      clearCaches: async () => did.push('clearCaches'),
      goHome: () => did.push('goHome'),
      reload: () => did.push('reload'),
    },
  };
};

test('Refresh site drops the offline copy, then reopens on Home', async () => {
  const f = fake(true, true);
  assert.equal(await refreshSite(f.deps), 'reloading');
  assert.deepEqual(f.did, ['unregister', 'clearCaches', 'goHome', 'reload']);
});

test('with no internet it changes nothing, so Dodgy still opens offline', async () => {
  for (const f of [fake(false, true), fake(true, false)]) {
    assert.equal(await refreshSite(f.deps), 'offline');
    assert.deepEqual(f.did, []);
  }
});
