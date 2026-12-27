// What the team's app says about the person signed in (Goldy, Dec 26: one form for all of it). Only what Dodgy signs
// notes and sets the 3D walk with is kept. Phone, email, Instagram, gear, and PBLeagues numbers never are.
import { DEFAULT_SETTINGS, type Settings } from './types.ts';

export interface TeamMe {
  /** A random key for this person, so a different one signing in here is noticed. */
  key: string;
  first: string;
  last: string;
  nickname: string;
  initials: string;
  staff?: boolean;
  number: string;
  /** Inches. */
  height?: number;
}

/** Only the fields above, whatever was sent, so nothing else can reach this device or its backups. */
function clean(sent: unknown): TeamMe | undefined {
  if (!sent || typeof sent !== 'object') return undefined;
  const m = sent as Record<string, unknown>;
  const text = (k: string, max: number) => { const v = m[k]; return typeof v === 'string' ? v.trim().slice(0, max) : ''; };
  const h = m.height;
  return {
    key: text('key', 100), first: text('first', 30), last: text('last', 30), nickname: text('nickname', 30),
    initials: text('initials', 4), number: text('number', 3),
    ...(typeof m.staff === 'boolean' && { staff: m.staff }),
    ...(typeof h === 'number' && h >= 54 && h <= 90 && { height: h }), // what the 3D walk takes
  };
}

const goesBy = (m: TeamMe) => m.nickname || [m.first, m.last].filter(Boolean).join(' ');

/** Sam “Sparky” Rivera. Empty when they haven't filled it in. */
export const fullName = (m: TeamMe) =>
  m.first || m.last ? [m.first, m.nickname && m.nickname !== m.first && `“${m.nickname}”`, m.last].filter(Boolean).join(' ') : m.nickname;

/**
 * The settings to change, or nothing. A field is taken only when it's filled in and different from what the team's
 * app said last time, so an empty one never wipes yours, and a height set in the walk stays until you change it there.
 * Signed out (nothing sent), everything stays as it was. When someone else signs in, theirs replaces all of it, blanks
 * too, so nobody signs notes with another person's initials.
 */
export function fromTeam(s: Settings, sent?: unknown): Partial<Settings> | undefined {
  const was = s.teamMe;
  const me = clean(sent);
  if (!me) return was?.on ? { teamMe: { ...was, on: false } } : undefined;
  if (was?.on && JSON.stringify(was.said) === JSON.stringify(me)) return undefined;
  const teamMe = { on: true, said: me };
  if (was && was.said.key !== me.key) {
    const { initials, staff = false, number, height } = me;
    return { teamMe, myName: goesBy(me), me: { initials, staff, number }, personHeight: height ? height / 12 : DEFAULT_SETTINGS.personHeight };
  }
  const news = <T,>(v: T, before: T | undefined) => v !== undefined && v !== '' && v !== before;
  const said = was?.said;
  const out: Partial<Settings> = { teamMe };
  if (news(goesBy(me), said && goesBy(said))) out.myName = goesBy(me);
  if (news(me.height, said?.height)) out.personHeight = me.height! / 12;
  const mine = { ...(s.me ?? { initials: '', staff: false, number: '' }) };
  if (news(me.initials, said?.initials)) mine.initials = me.initials;
  if (news(me.staff, said?.staff)) mine.staff = me.staff;
  if (news(me.number, said?.number)) mine.number = me.number;
  if (JSON.stringify(mine) !== JSON.stringify(s.me)) out.me = mine;
  return out;
}
