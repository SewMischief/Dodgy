/** "Seattle Uprising" -> "Uprising": the last word of a team's name, or the last two for short last words. */
export function shortTeam(name: string): string {
  const w = name.trim().split(/\s+/);
  if (w.length <= 1) return name;
  const last = w[w.length - 1];
  return last.length <= 4 && w.length > 2 ? w.slice(-2).join(' ') : last;
}
