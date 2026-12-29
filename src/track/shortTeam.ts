/**
 * "Seattle Uprising" -> "Uprising": the last word of a team's name, or the last two for short last words. A name of two
 * words that ends in "team" goes by the first, since "team" alone doesn't say which one: "Practice team" -> "Practice".
 */
export function shortTeam(name: string): string {
  const w = name.trim().split(/\s+/);
  if (w.length <= 1) return name;
  const last = w[w.length - 1];
  if (w.length === 2 && /^team$/i.test(last)) return w[0];
  return last.length <= 4 && w.length > 2 ? w.slice(-2).join(' ') : last;
}
