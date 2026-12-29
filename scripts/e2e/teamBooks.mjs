// The team's rulebooks, answered the way AC and we agreed (src/rules/team.ts). Tests use this stand-in, and never the real
// team's app. Like the real one, it only checks that a book is an object.
export function teamBooks() {
  const books = new Map();
  const removed = new Set();
  const show = ({ text: _t, save: _s, ...b }, who) => ({ ...b, mine: b.byId === who.id || !!who.owner });
  const list = (who) => ({ level: who.level, me: who.id, books: [...books.values()].map((b) => show(b, who)) });
  const no = (status, error, more) => ({ status, body: { error, ...more } });
  /** One call, as `who` ({ id, name, level, owner }), or null when signed out. */
  function answer(who, method, url, sent) {
    const id = decodeURIComponent(new URL(url).pathname.split('/')[3] ?? '');
    if (!who) return no(401, 'Sign in first.');
    if (!id) return { status: 200, body: list(who) };
    const b = books.get(id);
    if (method === 'GET') return b ? { status: 200, body: { book: { ...show(b, who), text: b.text } } } : no(404, 'That rulebook was removed.');
    if (method === 'DELETE') {
      if (b && !show(b, who).mine) return no(403, 'Only whoever added it can remove it.');
      if (b) removed.add(id);
      books.delete(id);
      return { status: 200, body: list(who) };
    }
    if (who.level !== 'game') return no(403, 'You can’t add rulebooks for the team.');
    if (sent.length > 1_048_576) return no(413, 'That rulebook is too big.');
    if (b?.save === who.id + sent) return { status: 200, body: { book: show(b, who) } };
    if (b || removed.has(id)) return no(409, 'It’s there already, or was removed.', { book: b ? show(b, who) : null });
    if (books.size >= 30) return no(400, 'The team has 30 rulebooks already.');
    const { name, has, text } = JSON.parse(sent);
    if (!name || name.length > 60 || has.length > 60 || !text || typeof text !== 'object') return no(400, 'Something is missing.');
    books.set(id, { id, name, has, text, by: who.name, byId: who.id, at: 1, save: who.id + sent });
    return { status: 200, body: { book: show(books.get(id), who) } };
  }
  return { answer, books };
}
