// The team's bunker logos, answered as the team's app does (docs/logos.md there). Tests use this stand-in, and never the
// real team's app.
export function teamLogoShelf() {
  const logos = new Map();
  const removed = new Set();
  const show = ({ url: _u, save: _s, ...l }, who) => ({ ...l, mine: l.byId === who.id || !!who.owner });
  const list = (who) => ({ level: who.level, me: who.id, logos: [...logos.values()].map((l) => show(l, who)) });
  const no = (status, error, more) => ({ status, body: { error, ...more } });
  /** One call, as `who` ({ id, name, level, owner }), or null when signed out. */
  function answer(who, method, url, sent) {
    const id = new URL(url).pathname.split('/')[3] ?? '';
    if (!who) return no(401, 'Sign in first.');
    if (!id) return { status: 200, body: list(who) };
    if (!/^[\w-]{15,40}$/.test(id)) return no(404, 'Not found.');
    const l = logos.get(id);
    if (method === 'GET') return l ? { status: 200, body: { logo: { ...show(l, who), url: l.url } } } : no(404, 'That logo was removed.');
    if (method === 'DELETE') {
      if (l && !show(l, who).mine) return no(403, "That's someone else's logo.");
      if (l) removed.add(id);
      logos.delete(id);
      return { status: 200, body: list(who) };
    }
    if (who.level !== 'game') return no(403, "You can't add logos for the team.");
    if (sent.length > 200 * 1024) return no(413, 'Too big.');
    const { name, w, h, url: pic } = JSON.parse(sent);
    if (!name || !Number.isInteger(w) || !Number.isInteger(h) || w > 1024 || h > 1024 || !/^data:image\/(webp|png);base64,[A-Za-z0-9+/]+=*$/.test(pic)) return no(400, 'Not understood.');
    if (l?.save === who.id + sent) return { status: 200, body: { logo: show(l, who) } };
    if (l || removed.has(id)) return no(409, 'It’s there already, or was removed.', { logo: l ? show(l, who) : null });
    if (logos.size >= 40) return no(400, 'The team has 40 logos. Remove an old one first.');
    logos.set(id, { id, name, w, h, url: pic, by: who.name, byId: who.id, at: 1, save: who.id + sent });
    return { status: 200, body: { logo: show(logos.get(id), who) } };
  }
  return { answer, logos };
}
