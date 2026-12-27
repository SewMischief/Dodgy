// What the team's app says about the person signed in (Goldy, Dec 26: one form for all of it). Only what Dodgy signs
// notes and sets the 3D walk with comes here. Phone, email, Instagram, gear, and PBLeagues numbers never do.
import type { Settings } from './types';

export interface TeamMe {
  first: string;
  last: string;
  nickname: string;
  initials: string;
  staff?: boolean;
  number: string;
  /** Inches. */
  height?: number;
}

const goesBy = (m: TeamMe) => m.nickname || [m.first, m.last].filter(Boolean).join(' ');

/** Sam “Sparky” Rivera. Empty when they haven't filled it in. */
export const fullName = (m: TeamMe) =>
  m.first || m.last ? [m.first, m.nickname && m.nickname !== m.first && `“${m.nickname}”`, m.last].filter(Boolean).join(' ') : m.nickname;

/**
 * The settings to change, or nothing. A field is taken only when it's filled in and different from what the team's
 * app said last time, so an empty one never wipes yours, and a height set in the walk stays until you change it there.
 * Signed out (no `me`), everything stays as it was.
 */
export function fromTeam(s: Settings, me?: TeamMe): Partial<Settings> | undefined {
  const was = s.teamMe;
  if (!me) return was?.on ? { teamMe: { ...was, on: false } } : undefined;
  if (was?.on && JSON.stringify(was.said) === JSON.stringify(me)) return undefined;
  const news = <T,>(v: T, before: T | undefined) => v !== undefined && v !== '' && v !== before;
  const said = was?.said;
  const out: Partial<Settings> = { teamMe: { on: true, said: me } };
  if (news(goesBy(me), said && goesBy(said))) out.myName = goesBy(me);
  if (news(me.height, said?.height)) out.personHeight = me.height! / 12;
  const mine = { ...(s.me ?? { initials: '', staff: false, number: '' }) };
  if (news(me.initials, said?.initials)) mine.initials = me.initials;
  if (news(me.staff, said?.staff)) mine.staff = me.staff;
  if (news(me.number, said?.number)) mine.number = me.number;
  if (JSON.stringify(mine) !== JSON.stringify(s.me)) out.me = mine;
  return out;
}
