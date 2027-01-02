// The 2026 NXL layouts, traced from the league's field pictures (public/maps/nxl-2026, 10 ft grid), but for the European
// Championships, which Goldy built (Jan 1). Pure data, no storage,
// so it can be tested on its own, and loaded only when it's added. World Cup 2026 is in src/track/seedWorldCup2026.ts.
import type { EventInfo, PlacedBunker } from './types';
import { mirrorHalf, type HalfRow } from './mirror.ts';
import europe from './trueLayouts/nxl-2026-european-championships-1.json' with { type: 'json' };

// Chart codes: MD = Dorito, SD = baby Dorito, Tr = pin, MT = Maya temple, T = temple, C = can, GB = giant brick,
// GW = giant wedge, Wg = mini wedge, Br = mini brick, SB = snake beam, MW = mini wall, Ck = cake, GP = clover.
// Rotation: 0 points a Dorito toward the 50, 270 points it at the Dorito-side sideline; 90 stands a long bunker across the field.

const TAMPA_BAY: HalfRow[] = [
  // Dorito side
  ['babydorito', 25, 13, 270], ['dorito', 40, 14, 270], ['dorito', 56.5, 14, 270], ['clover', 75, 16.5, 0],
  ['brick', 11.5, 18, 90, 'upright'], ['miniwall', 30.5, 30, 90], ['pin', 61.5, 32, 0], ['miniwall', 75, 34, 90],
  ['dorito', 16, 37, 0], ['maya', 50, 40.5, 0],
  // The snake beams from the 50 out to the giant wedges
  ['snake', 71, 41, 140], ['snake', 63, 48, 140], ['giantwedge', 57.5, 56, 90], ['pin', 75, 48.5, 0],
  // Back and middle
  ['temple', 12, 60, 0], ['can', 40, 68.5, 0], ['can', 68, 70.5, 0], ['temple', 18, 78, 0],
  ['giantbrick', 58, 85, 90], ['miniwall', 75, 90.5, 90], ['maya', 12, 98, 0],
  // Snake side
  ['snake', 29.5, 101.5, 0], ['snake', 39.5, 101.5, 0], ['snake', 49.5, 101.5, 0], ['snake', 59.5, 101.5, 0],
  ['cake', 34.5, 104.5, 90], ['brick', 44.5, 106, 0, 'lying'], ['wedge', 58, 106, 90, 'lying'],
  ['snake', 68, 97.5, 45], ['clover', 75, 103, 45],
];

const MID_ATLANTIC: HalfRow[] = [
  // Dorito side
  ['dorito', 30, 18, 270], ['dorito', 43, 14, 270], ['dorito', 60, 14, 270],
  ['giantwedge', 75, 14, 90], ['snake', 70, 20.5, 0], ['brick', 18.5, 24, 0, 'lying'],
  ['maya', 50, 30.5, 0], ['miniwall', 75, 34, 90], ['can', 12, 40.5, 0], ['giantbrick', 62, 45, 90], ['maya', 37.5, 48, 0],
  // Back and middle
  ['temple', 12.5, 60, 0], ['giantwedge', 75, 65.5, 90], ['can', 41.5, 68.5, 0],
  ['pin', 50, 80, 0], ['pin', 70, 78.5, 0], ['temple', 18, 80, 0],
  // The long snake and what's under it
  ['snake', 29, 90.5, 0], ['snake', 39.5, 90.5, 0], ['snake', 49.5, 90.5, 0], ['snake', 59.5, 90.5, 0], ['snake', 69.8, 90.5, 0],
  ['wedge', 31.5, 95, 90, 'lying'], ['miniwall', 49, 95, 90], ['miniwall', 75, 95, 90],
  ['brick', 18, 104, 0, 'lying'], ['babydorito', 42.5, 107, 90], ['clover', 62, 104.5, 0],
];

const MIDWEST: HalfRow[] = [
  // Dorito side
  ['temple', 18, 20, 0], ['dorito', 33, 18, 270], ['dorito', 46.5, 14, 270], ['dorito', 60, 14, 270],
  ['miniwall', 75, 15, 90], ['snake', 70, 19.5, 0],
  ['brick', 28, 34, 0, 'lying'], ['can', 12, 40.5, 0], ['can', 41.5, 42, 0], ['pin', 60, 40.5, 0], ['pin', 70, 40.5, 0],
  // On the 50: giant brick between two giant wedges
  ['giantwedge', 75, 52, 270], ['giantbrick', 75, 60, 90], ['giantwedge', 75, 68, 90],
  // Back and middle
  ['temple', 27.5, 60, 0], ['maya', 57.5, 68, 0], ['maya', 12, 78, 0],
  // The long snake and what's under it
  ['snake', 34.2, 79.5, 0], ['snake', 44.4, 79.5, 0], ['snake', 54.6, 79.5, 0], ['snake', 64.8, 79.5, 0], ['snake', 75, 79.5, 0],
  ['cake', 38, 82, 90], ['miniwall', 50.5, 83.5, 90], ['miniwall', 75, 83.5, 90],
  // Snake side
  ['clover', 64, 94, 0], ['snake', 75, 94, 0], ['babydorito', 17.5, 97, 90],
  ['brick', 31.5, 104, 0, 'lying'], ['snake', 50, 102, 0], ['wedge', 48.5, 106, 90, 'lying'], ['giantbrick', 75, 105.5, 90],
];

const LONESTAR: HalfRow[] = [
  // Dorito side
  ['wedge', 11, 18, 90, 'lying'], ['maya', 27.5, 22.5, 0], ['babydorito', 40, 18.5, 270], ['dorito', 53.5, 14, 270], ['dorito', 66.5, 14, 270],
  // The X at the top: clover on the 50 with snake beams angled back toward each base
  ['clover', 75, 25.5, 45], ['snake', 67.5, 32.5, 135], ['snake', 60, 40, 135],
  ['temple', 18, 38.5, 0], ['brick', 48, 40.5, 0, 'lying'], ['giantbrick', 75, 45, 90], ['can', 38, 48.5, 0],
  // Middle
  ['can', 12, 60, 0], ['giantwedge', 52.5, 60, 0], ['pin', 68.5, 60.5, 0],
  ['maya', 37.5, 72.5, 0], ['giantbrick', 75, 75, 90], ['pin', 68, 80, 0], ['temple', 18, 82.5, 0],
  // The X at the bottom
  ['snake', 60, 80.5, 45], ['snake', 67.5, 88, 45], ['clover', 75, 95.5, 45],
  // Snake side
  ['miniwall', 31, 95, 90], ['snake', 35, 99.5, 0], ['cake', 38, 102.5, 90],
  ['snake', 50, 99.5, 0], ['snake', 60, 99.5, 0], ['miniwall', 55, 103, 90],
  ['brick', 11.5, 102.5, 90, 'upright'], ['dorito', 67, 106.5, 90],
];

const NOTE = 'Field layout traced from the NXL map, so bunker spots are close but not exact.';

export interface NxlLayout {
  /** Layout id, fixed so it's only ever added once. */
  id: string;
  /** "Tampa Bay 2026": the event's name with its year. */
  name: string;
  event: EventInfo;
  /** How it was first built in: half of it, or Goldy's whole field. Fixes since are in trueLayouts.ts. */
  first: HalfRow[] | { bunkers: PlacedBunker[] };
}

/** The bunkers a layout was first built in with. */
export const firstBunkers = ({ id, first }: NxlLayout): PlacedBunker[] => (Array.isArray(first) ? mirrorHalf(first, id + '-') : first.bunkers);

/** 2026 season in order. Dates and places are from the NXL pictures, and nxlpaintball.com for Europe. */
export const NXL_2026_LAYOUTS: NxlLayout[] = [
  { id: 'nxl-2026-tampa-bay', name: 'Tampa Bay 2026', event: { name: 'NXL Tampa Bay', place: 'Tampa Bay, FL', start: '2026-03-19', end: '2026-03-22', notes: NOTE }, first: TAMPA_BAY },
  { id: 'nxl-2026-mid-atlantic', name: 'Mid-Atlantic Open 2026', event: { name: 'NXL Mid-Atlantic Open', place: 'Dover, DE', start: '2026-04-30', end: '2026-05-03', notes: NOTE }, first: MID_ATLANTIC },
  { id: 'nxl-2026-midwest', name: 'Midwest Open 2026', event: { name: 'NXL Midwest Open', place: 'Cincinnati, OH', start: '2026-06-25', end: '2026-06-28', notes: NOTE }, first: MIDWEST },
  { id: 'nxl-2026-european-championships', name: 'European Championships 2026', event: { name: 'NXL European Championships', place: 'Dreux, France', start: '2026-09-03', end: '2026-09-06' }, first: { bunkers: europe as PlacedBunker[] } },
  { id: 'nxl-2026-lonestar', name: 'Lonestar Open 2026', event: { name: 'NXL Lonestar Open', place: 'Garland, TX', start: '2026-09-17', end: '2026-09-20', notes: NOTE }, first: LONESTAR },
];
