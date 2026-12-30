import '../../scripts/test-shapes.mjs';
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';

const THREE = await import('three');
const { clear, entries, get } = await import('idb-keyval');
const L = await import('./logos.ts');
const { logoDecals, logoGeometry, LOGO_LOOK, nameDecals, nameSheet, sheetSpot } = await import('./logoPaint.ts');
const { DEFAULT_LIBRARY, placedHeight, typeById } = await import('./library.ts');
const { placeBunker } = await import('./scene3d.ts');
const { exampleLayouts } = await import('../field/examples.ts');
const { clearBehind, cutOut, plainBehind, shownPart } = await import('./logoUpload.ts');
const { backupFile, readBackup, restoreBackup } = await import('./backup.ts');
const { deleteLayout, saveLayout } = await import('./store.ts');

beforeEach(() => clear());
const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const field = exampleLayouts().find((l) => /World Cup 2026/.test(l.name))!.bunkers;
const all = L.SET_LOGOS.map((p) => p.id);
const has = (id: string) => all.includes(id);

test("Goldy's spots (Dec 29): one side of Doritos, none on snake beams or clovers, two sides on the rest", () => {
  for (const t of DEFAULT_LIBRARY)
    for (const o of t.orientations) assert.equal(L.logoSides(t.id, o).length, /snake|clover/.test(t.id) ? 0 : /dorito|cake/.test(t.id) ? 1 : 2, t.id);
  assert.deepEqual(L.logoSides('giantbrick', 'upright'), [[1, 0], [-1, 0]], 'the short ends');
  assert.deepEqual(L.logoSides('giantwedge', 'lying'), [[0, 1], [0, -1]], 'front and back');
});

test('every spot takes a logo of any shape, at about the approved size, and it stays on the bunker', () => {
  for (const t of DEFAULT_LIBRARY)
    for (const o of t.orientations)
      for (const aspect of [1, 1.2, 3.55]) {
        const d = logoDecals(t, o, false, aspect);
        assert.equal(d.length, L.logoSides(t.id, o).length, `${t.id} ${o} ${aspect}`);
        for (const { w, h, pos, nor } of d) {
          assert.ok(w * 12 >= (t.id === 'babydorito' ? 17 : 21) && w <= 3.5, `${t.id} ${o} ${aspect}: ${(w * 12).toFixed(0)} in`);
          assert.ok(Math.abs(w / h - aspect) < 0.01);
          for (let i = 0; i < pos.length; i += 3) {
            assert.ok(pos[i + 1] > 0.2 && pos[i + 1] < placedHeight(t, o), 'on the bunker, off the ground');
            assert.ok(Math.hypot(nor[i], nor[i + 1], nor[i + 2]) > 0.99);
          }
        }
      }
});

test('logos face out and read left to right, on mirrored bunkers too', () => {
  const t = typeById(DEFAULT_LIBRARY, 'giantbrick')!;
  for (const flip of [false, true]) {
    const m = placeBunker({ x: 40, y: 30, rot: 25, orientation: 'upright', flip }, t);
    m.updateMatrix();
    const g = logoGeometry([{ t, o: 'upright', over: false, logo: 'a', at: m.matrix }], [{ id: 'a', name: '', url: '', w: 512, h: 400 }]);
    const [p, n, uv] = ['position', 'normal', 'uv'].map((k) => g.getAttribute(k));
    const v = (a: typeof p, i: number) => new THREE.Vector3().fromBufferAttribute(a as never, i);
    for (let k = 0; k < g.index!.count; k += 12) {
      const [a, b, c] = [0, 1, 2].map((i) => g.index!.getX(k + i));
      const face = v(p, b).sub(v(p, a)).cross(v(p, c).sub(v(p, a))).normalize();
      const out = v(n, a);
      assert.ok(face.dot(out) > 0.5, 'its front is outside');
      assert.ok(out.dot(v(p, a).sub(m.position).setY(0)) > 0, 'faces away from the bunker');
      // Right, for someone looking at it: up crossed with the way it faces.
      const right = new THREE.Vector3(0, 1, 0).cross(out);
      const row = Math.floor(a / 11) * 11;
      assert.ok(right.dot(v(p, row + 10).sub(v(p, row))) * (uv.getX(row + 10) - uv.getX(row)) > 0, 'not backward');
    }
  }
});

test('a dragged bunker takes its logo along', () => {
  const t = typeById(DEFAULT_LIBRARY, 'can')!;
  const at = new THREE.Matrix4();
  const g = logoGeometry([{ t, o: 'upright', over: false, logo: 'a', at }], [{ id: 'a', name: '', url: '', w: 1, h: 1 }]);
  const x = g.getAttribute('position').getX(0);
  assert.equal(g.follow(), false, 'nothing to do while nothing moves');
  at.setPosition(10, 0, 0);
  assert.equal(g.follow(), true);
  assert.ok(Math.abs(g.getAttribute('position').getX(0) - x - 10) < 1e-4);
});

test('the mix: every checked logo on each half, own picks win, and a pick never reshuffles the rest', () => {
  const picks = { on: all.slice(0, 6), own: {} };
  const worn = L.wornLogos(field, picks, has);
  assert.equal(Object.keys(worn).length, field.filter((b) => !/snake|clover/.test(b.typeId)).length);
  for (const right of [false, true]) assert.equal(new Set(field.filter((b) => b.x > 75 === right).map((b) => worn[b.id]).filter(Boolean)).size, 6);
  const [id, other] = Object.keys(worn);
  const next = L.wornLogos(field, L.pickLogo(L.pickLogo(picks, id, 'kinetic'), other, L.NO_LOGO), has);
  assert.equal(next[id], 'kinetic');
  assert.ok(!(other in next));
  for (const k of Object.keys(worn)) if (k !== id && k !== other) assert.equal(next[k], worn[k]);
  assert.deepEqual(L.pickLogo(L.pickLogo(picks, id, 'dbs'), id, null), picks, 'back to the mix');
});

test('a logo that is gone leaves its bunker plain', () => {
  const b = field.find((x) => L.takesLogo(x))!;
  assert.ok(!(b.id in L.wornLogos(field, { on: all, own: { [b.id]: 'my-gone' } }, has)));
  assert.deepEqual(L.wornLogos(field, { on: ['my-gone'], own: {} }, has), {});
});

test('sixteen at most, each with its own clear part of the one picture', () => {
  const many = Array.from({ length: 20 }, (_, i) => 'l' + i);
  let p = L.NO_PICKS;
  for (const id of many) p = L.toggleLogo(p, id, () => true);
  assert.equal(p.on.length, 16);
  const own = Object.fromEntries(field.filter(L.takesLogo).slice(0, 4).map((b, i) => [b.id, 'l' + (16 + i)]));
  assert.ok(new Set(Object.values(L.wornLogos(field, { ...p, own }, () => true))).size <= 16);
  const px = (n: number) => sheetSpot(0, n, 1)[2] * 1024;
  assert.ok(px(4) > 490 && px(16) > 240);
  const spots = many.slice(0, 16).map((_, i) => sheetSpot(i, 16, 1.5));
  spots.forEach((a, i) => spots.slice(0, i).forEach((b) => assert.ok(a[0] >= b[0] + b[2] || b[0] >= a[0] + a[2] || a[1] >= b[1] + b[3] || b[1] >= a[1] + a[3])));
});

test("a logo removed from this device doesn't count toward the sixteen", () => {
  const many = Array.from({ length: 17 }, (_, i) => 'l' + i);
  const left = (id: string) => id !== 'l3';
  const p = { on: many.slice(0, 16), own: {} };
  assert.equal(L.toggleLogo(p, 'l16', () => true), p, 'full');
  const next = L.toggleLogo(p, 'l16', left);
  assert.ok(next.on.includes('l16'));
  assert.ok(Object.values(L.wornLogos(field, next, left)).includes('l16'), 'and it shows');
  assert.ok(L.logosFull(next, left));
});

test('every bunker takes a name, clear of the ground, on the bunker, and under a logo on the same side', () => {
  for (const t of DEFAULT_LIBRARY.filter((t) => t.id !== 'startbase'))
    for (const o of t.orientations)
      for (const aspect of [1.5, 3.5, 7]) {
        const logos = logoDecals(t, o, false, 1.5);
        for (const under of [[], logos]) {
          const names = nameDecals(t, o, false, () => aspect, under);
          assert.equal(names.length, t.shape === 'triangle' ? 3 : 2, t.id);
          for (const { w, h, low, dir, pos, nor } of names) {
            const what = `${t.id} ${o} ${aspect} ${under.length ? 'under a logo' : ''}: ${w.toFixed(2)} by ${h.toFixed(2)} ft`;
            assert.ok(h >= 0.2 && h <= 0.9, what);
            assert.ok(Math.abs(w / h - aspect) < 0.01, what);
            const logo = under.find((l) => l.dir[0] * dir[0] + l.dir[1] * dir[1] > 0.7);
            if (logo) assert.ok(low + h <= logo.low + 0.01, what + ', on the logo');
            assert.ok([...pos, ...nor].every(Number.isFinite), what);
            for (let i = 1; i < pos.length; i += 3) assert.ok(pos[i] > 0.1 && pos[i] < placedHeight(t, o), what);
          }
        }
      }
});

test('each side has the name of the end it looks toward, and mirrored bunkers do too', () => {
  const t = typeById(DEFAULT_LIBRARY, 'can')!;
  const names = nameSheet(['LEFT', 'RIGHT'], (s) => s.length * 60);
  for (const [flip, rot] of [[false, 0], [true, 0], [false, 180], [true, 180]] as const) {
    const m = placeBunker({ x: 40, y: 30, rot, orientation: 'upright', flip }, t);
    m.updateMatrix();
    const g = logoGeometry([{ t, o: 'upright', over: false, name: (end) => (end === 1 ? 'LEFT' : 'RIGHT'), at: m.matrix }], [], names);
    const [p, uv] = [g.getAttribute('position'), g.getAttribute('uv')];
    assert.equal(p.count, 242);
    const [, , w] = names.spots.get('LEFT')!;
    for (let i = 0; i < p.count; i++) assert.equal(uv.getX(i) * 1024 < 6 + w + 6, p.getX(i) < m.position.x, `${flip} ${rot}`);
  }
});

test('names line up in rows and never overlap or run off the picture', () => {
  const texts = Array.from({ length: 40 }, (_, i) => 'N'.repeat(1 + (i % 30)) + i);
  const { tall, spots } = nameSheet(texts, (s) => s.length * 55);
  const at = [...spots.values()];
  assert.equal(at.length, 40);
  at.forEach(([x, y, w, h], i) => {
    assert.ok(x >= 6 && x + w <= 1018 && y + h < tall);
    for (const [a, b, c, d] of at.slice(i + 1)) assert.ok(x + w < a || a + c < x || y + h < b || b + d < y);
  });
  assert.deepEqual(nameSheet([], () => 0).tall, 0);
});

test('a very tall or very wide logo still sits clear of the ground', () => {
  for (const t of DEFAULT_LIBRARY)
    for (const o of t.orientations)
      for (const aspect of [0.1, 0.2, 0.25, 0.5, 6, 10]) {
        const d = logoDecals(t, o, false, aspect);
        assert.equal(d.length, L.logoSides(t.id, o).length);
        for (const { pos, nor } of d) {
          assert.ok([...pos, ...nor].every(Number.isFinite), `${t.id} ${aspect}`);
          for (let i = 1; i < pos.length; i += 3) assert.ok(pos[i] > 0.1, `${t.id} ${aspect}`);
        }
      }
});

test('a full World Cup field with sixteen logos is one small mesh', () => {
  const pics = Array.from({ length: 16 }, (_, i) => ({ id: 'l' + i, name: '', url: '', w: 512, h: 200 + i * 20 }));
  const worn = L.wornLogos(field, { on: pics.map((p) => p.id), own: {} }, () => true);
  const list = field.filter((b) => worn[b.id]).map((b) => {
    const m = placeBunker(b, typeById(DEFAULT_LIBRARY, b.typeId)!);
    m.updateMatrix();
    return { t: typeById(DEFAULT_LIBRARY, b.typeId)!, o: b.orientation, over: !!b.over, logo: worn[b.id], at: m.matrix };
  });
  const g = logoGeometry(list, pics);
  assert.ok(g.index!.count / 3 < 16_000, `${g.index!.count / 3} triangles`);
});

test('picks go with the event, or with the field on its own; never in the layout', async () => {
  const p = { on: ['dbs'], own: { b1: 'eclipse' } };
  await L.savePicks({ id: 'f1', eventId: 'e1' }, p);
  assert.deepEqual(await L.loadPicks({ id: 'f2', eventId: 'e1' }), p, 'another field of the same event');
  assert.deepEqual(await L.loadPicks({ id: 'f1' }), L.NO_PICKS);
  await saveLayout({ id: 'f1', name: 'f1', createdAt: 1, updatedAt: 1, bunkers: [], zones: [] } as never);
  await L.savePicks({ id: 'f1' }, p);
  assert.ok(!JSON.stringify(await get('layout:f1')).includes('dbs'));
  await deleteLayout('f1');
  assert.deepEqual(await L.loadPicks({ id: 'f1' }), L.NO_PICKS, 'gone with its field');
  await L.savePicks({ id: 'f1', eventId: 'e1' }, L.NO_PICKS);
  assert.equal((await entries()).filter(([k]) => String(k).startsWith('logos:')).length, 0, 'no logos leaves nothing behind');
});

test('a backup brings back added logos and picks, and one from before logos still restores', async () => {
  const before = await (await backupFile()).text();
  const mine = { id: 'my-1', name: 'Acme', url: 'data:image/webp;base64,AAAA', w: 512, h: 256 };
  await L.saveOwnLogo(mine, 5);
  await L.savePicks({ id: 'f1' }, { on: ['my-1'], own: {} });
  const file = await (await backupFile()).text();
  await clear();
  await restoreBackup(readBackup(file).file);
  assert.deepEqual(await L.loadOwnLogos(), [{ ...mine, at: 5 }]);
  assert.deepEqual((await L.loadPicks({ id: 'f1' })).on, ['my-1']);
  await restoreBackup(readBackup(before).file);
  assert.deepEqual(await L.loadOwnLogos(), []);
  assert.deepEqual(await L.loadPicks({ id: 'f1' }), L.NO_PICKS);
});

test('the DBS theme has the worn kit, a field can pick either, and it comes with DBS logos', async () => {
  assert.equal(L.kitOf(L.NO_PICKS, 'dbs'), 'dbs');
  assert.equal(L.kitOf(L.NO_PICKS, 'classic'), 'normal');
  assert.equal(L.kitOf({ ...L.NO_PICKS, kit: 'normal' }, 'dbs'), 'normal');
  assert.equal(L.kitOf({ ...L.NO_PICKS, kit: 'dbs' }, undefined), 'dbs');
  assert.deepEqual(L.kitPicks({ on: [], own: { b1: 'eclipse' } }, 'dbs'), { on: ['dbs'], own: { b1: 'eclipse' } });
  const mine = { on: ['findlay'], own: {} };
  assert.equal(L.kitPicks(mine, 'dbs'), mine, 'checked logos win');
  assert.equal(L.kitPicks(L.NO_PICKS, 'normal'), L.NO_PICKS);
  // DBS goes on the cans, Maya temples, and giant bricks, and on any bunker that picks it. Checked logos go everywhere, as always.
  const field = ['can', 'maya', 'giantbrick', 'brick', 'temple', 'dorito', 'pin', 'snake'].map((typeId) => ({ id: typeId, typeId, x: 10, y: 10, rot: 0, orientation: 'upright' }) as never);
  const all = () => true;
  assert.deepEqual(L.wornLogos(field, L.NO_PICKS, all, 'dbs'), { can: 'dbs', maya: 'dbs', giantbrick: 'dbs' });
  assert.deepEqual(L.wornLogos(field, { on: [], own: { pin: 'dbs', can: L.NO_LOGO } }, all, 'dbs'), { maya: 'dbs', giantbrick: 'dbs', pin: 'dbs' });
  assert.equal(Object.keys(L.wornLogos(field, mine, all, 'dbs')).length, 7);
  assert.deepEqual(L.wornLogos(field, L.NO_PICKS, all), {});
  assert.deepEqual(L.wornLogos(field, L.NO_PICKS, all, 'worn'), {}, 'worn has no logos of its own');
  // The kit is saved with no logos, and a backup takes it along.
  const p = { on: [], own: {}, kit: 'normal' as const };
  await L.savePicks({ id: 'k1' }, p);
  const file = await (await backupFile()).text();
  await clear();
  await restoreBackup(readBackup(file).file);
  assert.deepEqual(await L.loadPicks({ id: 'k1' }), p);
  await clear();
});

/** A white picture with a dark box in it, and a white hole in that. */
const boxed = () => {
  const [width, height] = [40, 30];
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 5; y < 25; y++) for (let x = 10; x < 30; x++) if (x < 17 || x > 22 || y < 12 || y > 17) data.set([20, 20, 60], (y * width + x) * 4);
  return { data, width, height };
};
test('a plain background clears from the edges in, and white inside the logo stays', () => {
  const d = boxed();
  const a = (x: number, y: number) => d.data[(y * d.width + x) * 4 + 3];
  assert.ok(plainBehind(d) && !cutOut(d));
  clearBehind(d);
  assert.deepEqual([a(0, 0), a(20, 15), a(13, 8)], [0, 255, 255]);
  assert.ok(cutOut(d));
  const [x, y, w, h] = shownPart(d);
  assert.deepEqual([x, y, w, h], [10, 5, 20, 20]);
});
test('a photo is kept whole', () => {
  const d = boxed();
  for (let i = 0; i < d.data.length; i += 4) if (d.data[i] === 255) d.data[i] = 90;
  assert.ok(!plainBehind(d) && !cutOut(d));
});

test('paint in Play lands on top of the logos', () => {
  const [, factor, units] = read('../play/game.js').match(/function clearPaint[^]*?polygonOffsetFactor:(-\d+),polygonOffsetUnits:(-\d+)/)!;
  assert.ok(+factor < LOGO_LOOK.polygonOffsetFactor && +units < LOGO_LOOK.polygonOffsetUnits);
  assert.match(read('../play/game.js'), /paint\.renderOrder=1/);
});

test('our logos are small, and are kept offline in Dodgy and Field Day', () => {
  const dir = new URL('../../public/logos/', import.meta.url);
  const files = readdirSync(dir);
  assert.deepEqual(files.sort(), all.map((id) => id + '.webp').sort());
  assert.ok(files.reduce((n, f) => n + statSync(new URL(f, dir)).size, 0) < 230_000);
  const cfg = read('../../vite.config.ts');
  assert.equal([...cfg.matchAll(/globPatterns: \[[^\]]*'logos\/\*\.webp'[^\]]*\]/g)].length, 2);
  assert.match(cfg, /const FIELD_FILES = \[[^\]]*\.\.\.LOGOS/);
  // Uploads are Dodgy only for now (Goldy, Dec 29).
  assert.match(read('./solo.ts'), /export const LOGO_UPLOADS = !SOLO;/);
});

test('a logo that finishes sending after its field was left joins the picks saved by then, or the ones on screen', async () => {
  const l = { id: 'left', eventId: undefined };
  const add: L.ChangePicks = (p) => (p.on.includes('new') ? p : { ...p, on: [...p.on, 'new'] });
  // Left, and other logos were checked since.
  await L.savePicks(l, { on: ['dbs', 'findlay'], own: { b1: 'eclipse' } });
  await L.pickLater(l, add);
  assert.deepEqual(await L.loadPicks(l), { on: ['dbs', 'findlay', 'new'], own: { b1: 'eclipse' } });

  // Open again, and still reading what's saved: it goes to that field once it has, never around it.
  let shown: L.LogoPicks = L.NO_PICKS;
  let read = () => {};
  const ready = new Promise<void>((done) => (read = done));
  const shut = L.openPicks(l, { ready, pick: (to) => (shown = to(shown)) });
  const later = L.pickLater(l, add);
  shown = { on: ['kinetic'], own: {} };
  read();
  await later;
  assert.deepEqual(shown.on, ['kinetic', 'new']);

  // Left again before it had read them: straight in what's saved.
  await L.savePicks(l, { on: ['dbs'], own: {} });
  const after = L.pickLater(l, add);
  shut();
  await after;
  assert.deepEqual((await L.loadPicks(l)).on, ['dbs', 'new']);
  assert.deepEqual(shown.on, ['kinetic', 'new'], 'the closed field hears nothing');

  // Opened just as it's being saved: it hears too, once.
  await L.savePicks(l, { on: ['dbs'], own: {} });
  const both = L.pickLater(l, add);
  shown = { on: ['dbs'], own: {} };
  const shutToo = L.openPicks(l, { ready: Promise.resolve(), pick: (to) => (shown = to(shown)) });
  await both;
  assert.deepEqual([shown.on, (await L.loadPicks(l)).on], [['dbs', 'new'], ['dbs', 'new']]);
  shutToo();
});
