// Writes src/physics/laneSpread.json: for every lane length 10 to 250 ft (5 ft steps), the speed the ball arrives at
// and the spread a 0 to 2 mph breeze from any direction puts on it. Run: node scripts/lane-spread.ts
import { writeFileSync } from 'node:fs';
import { LANE_FPS, windSpread, STATIONS } from '../src/physics/lanes.ts';
import { aim, dragK, fly } from '../src/physics/ballistics.ts';

const out = { step: 5, first: 10, fps: [] as number[], spread: [] as number[][][] };
const k = dragK();
for (let d = out.first; d <= 250; d += out.step) {
  const a = aim(LANE_FPS, k, d, { target: 3, height: 4, cap: 30 })!;
  out.fps.push(Math.round(fly(LANE_FPS, k, a, d, { height: 4, ground: false })!.v * 10) / 10);
  const s = windSpread(d)!;
  out.spread.push(Array.from({ length: STATIONS + 1 }, (_, i) => [s.side[i], s.up[i], s.down[i]]));
}
writeFileSync(new URL('../src/physics/laneSpread.json', import.meta.url), JSON.stringify(out) + '\n');
console.log(`${out.fps.length} lane lengths written`);
