// Writes src/physics/laneSpread.json: for every paint (PAINTS, best to worst) and every lane length 10 to 250 ft
// (5 ft steps, or as far as it reaches), the speed the ball arrives at and the spread a 0 to 2 mph breeze from any direction puts on it.
// Run: node scripts/lane-spread.ts
import { writeFileSync } from 'node:fs';
import { PAINTS, STATIONS, laneAim, paintFps, paintK, windSpread } from '../src/physics/lanes.ts';
import { fly } from '../src/physics/ballistics.ts';

const out = { step: 5, first: 10, paints: [] as Array<{ fps: number[]; spread: number[][][] }> };
PAINTS.forEach((_, p) => {
  const t = { fps: [] as number[], spread: [] as number[][][] };
  for (let d = out.first; d <= 250; d += out.step) {
    // Weak paint can't reach the far end, even aimed 30° up: its table just stops sooner.
    const a = laneAim(d, 4, 3, p);
    const s = a === null ? null : windSpread(d, { paint: p });
    if (a === null || !s) break;
    t.fps.push(Math.round(fly(paintFps(p), paintK(p), a, d, { height: 4, ground: false })!.v * 10) / 10);
    t.spread.push(Array.from({ length: STATIONS + 1 }, (_, i) => [s.side[i], s.up[i], s.down[i]]));
  }
  out.paints.push(t);
});
writeFileSync(new URL('../src/physics/laneSpread.json', import.meta.url), JSON.stringify(out) + '\n');
console.log(`${out.paints.length} paints x ${out.paints[0].fps.length} lane lengths written`);
