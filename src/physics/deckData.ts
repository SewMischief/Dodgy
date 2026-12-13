// The physics deck's published shot data (docs/physics-deck/1-shot-data, copied to public/deck/shot-data.json by
// scripts/build-deck.py). Fetched only the first time something asks, then kept in memory (and cached for offline).
// For any shot the tables don't hold, use shot() in ballistics.ts, which matches these numbers.

export type Row = Record<string, number | string>;
interface Table { cols: string[]; rows: (number | string)[][] }
interface ShotData { version: string; tables: Record<string, Table> }

let data: Promise<ShotData> | null = null;
export function loadShotData(): Promise<ShotData> {
  data ??= fetch(`${import.meta.env.BASE_URL}deck/shot-data.json`).then((r) => {
    if (!r.ok) throw new Error(`shot data ${r.status}`);
    return r.json() as Promise<ShotData>;
  });
  data.catch(() => (data = null));
  return data;
}

/** One table as rows of { column: value }, e.g. table('1-shot-numbers') or table('3-wind-5mph'). */
export async function table(name: string): Promise<Row[]> {
  const t = (await loadShotData()).tables[name];
  if (!t) throw new Error(`no table ${name}`);
  return t.rows.map((r) => Object.fromEntries(t.cols.map((c, i) => [c, r[i]])));
}

/** Names of every table, for a quick look. */
export async function tableNames(): Promise<string[]> {
  return Object.keys((await loadShotData()).tables);
}
