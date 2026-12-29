// The team's trips (Team › Trip), answered the way AC and we agreed (src/events/teamTrip.ts). Tests use this stand-in, and
// never the real team's app.
//
// A save replaces every field, the same save again counts once, one that started from an older version is refused, and a
// trip's id can't be used again once it's removed.
export function teamTrips(origin) {
  const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET, PUT, DELETE', 'access-control-allow-headers': 'content-type' };
  const app = `<ol></ol><script>onmessage = (e) => { document.querySelector('ol').innerHTML += '<li>' + e.data.dodgy.tab + ' ' + (e.data.dodgy.trip ?? '-') + '</li>'; };
    parent.postMessage({ logistics: { signedIn: true, approved: true, owner: true, title: 'x' } }, '*');</script>`;
  const blank = { place: '', start: '', end: '', teams: [], version: 1, by: 'Goldy', at: 1 };
  const team = {
    trips: new Map(),
    removed: new Set(),
    /** Every save that got there, as it was sent. */
    saves: [],
    signedIn: true,
    /** The team's app can't be reached. */
    down: false,
    /** How many times a device asked for trips, or sent one. */
    asked: 0,
    canSend: true,
    /** The team's default tournament: a trip's id, or '' for none. */
    default: '',
    /** What happens to a save: it 'works', its answer is 'lost', it 'never' gets there, or it's 'slow'. */
    save: 'works',
    add: (id, trip) => team.trips.set(id, { ...blank, id, ...trip }),
    /** Someone changes a trip in the team's app. */
    change: (id, trip) => team.trips.set(id, { ...team.trips.get(id), ...trip, version: team.trips.get(id).version + 1 }),
    remove: (id) => (team.trips.delete(id), team.removed.add(id), team.default === id && (team.default = '')),
    /** One device that talks to this team. `canSend`: whether its person may, if not like everyone. */
    join: (ctx, canSend) => ctx.route('https://logistics.sewmischief.com/**', (r) => answer(r, canSend ?? team.canSend)),
  };
  async function answer(r, canSend) {
    const q = r.request();
    const path = new URL(q.url()).pathname;
    if (!path.startsWith('/api/')) return r.fulfill({ contentType: 'text/html', body: app });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    const say = (status, json) => r.fulfill({ status, json, headers });
    if (!path.startsWith('/api/tournaments') && path !== '/api/default-trip') return say(404, { error: 'Not found.' });
    team.asked++;
    if (team.down) return r.abort();
    if (!team.signedIn) return say(401, { error: 'Sign in first.' });
    if (q.method() === 'GET') return say(200, { canSend, trips: [...team.trips.values()], default: team.default });
    if (team.save === 'never') return r.abort();
    if (path === '/api/default-trip') {
      const { trip } = q.postDataJSON();
      if (!canSend || (trip && !team.trips.has(trip))) return say(canSend ? 404 : 403, { error: 'No.' });
      return say(200, { default: (team.default = trip) });
    }
    const id = path.split('/')[3];
    const { base, ...info } = q.postDataJSON();
    team.saves.push({ id, base, ...info });
    const was = team.trips.get(id);
    const again = was?.version === base + 1 && Object.keys(info).every((k) => String(was[k]) === String(info[k]));
    if (!again) {
      if (team.removed.has(id) || (was?.version ?? 0) !== base) return say(409, { error: 'Changed.', trip: was ?? null });
      team.trips.set(id, { ...blank, ...was, ...info, id, version: base + 1 });
    }
    if (team.save === 'lost') return r.abort();
    if (team.save === 'slow') await new Promise((done) => setTimeout(done, 1500));
    return say(200, { trip: team.trips.get(id) });
  }
  return team;
}
