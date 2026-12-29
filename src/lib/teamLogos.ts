import { usesTeam } from '../plans/gate.ts';
import { dropOwnLogo, loadOwnLogos, LOGO_LEVEL, saveOwnLogo, type LogoPic } from './logos.ts';
import { isObj, takeTurns, teamCall, text, whyNot } from './teamCall.ts';

// Bunker logos for the whole team (Goldy, Dec 29), kept by the team's private app (Logistics), like the team's rulebooks.
// People at the Game plan level add them, everyone signed in gets them, and only whoever added one, or Goldy, removes it.
// Only the logos are shared: which bunker wears which stays on each device. Field Day never loads this file.

type TeamLogo = Omit<LogoPic, 'url' | 'team' | 'sent'> & { team: { by: string; mine: boolean } };
interface List {
  level: string;
  logos: TeamLogo[];
}

const call = teamCall('logos');
const inTurn = takeTurns();

const size = (v: unknown): v is number => typeof v === 'number' && v >= 1 && v <= 1024;
const cleanOne = (v: unknown): TeamLogo | null =>
  isObj(v) && typeof v.id === 'string' && /^[\w-]{15,40}$/.test(v.id) && size(v.w) && size(v.h)
    ? { id: v.id, name: text(v.name, 30) || 'Logo', w: v.w, h: v.h, team: { by: text(v.by, 100) || 'Someone', mine: v.mine === true } }
    : null;
const cleanList = (b: Record<string, unknown>): List | null =>
  Array.isArray(b.logos) ? { level: text(b.level, 20), logos: b.logos.map(cleanOne).filter((x) => !!x) } : null;
/** Only a picture itself, never an address to load one from. */
const cleanUrl = (v: unknown) => (typeof v === 'string' && v.length < 200_000 && /^data:image\/(webp|png);base64,[A-Za-z0-9+/]+=*$/.test(v) ? v : null);

/** Brings this device's logos in step with the team's list. */
async function match({ level, logos }: List): Promise<void> {
  localStorage.setItem(LOGO_LEVEL, level);
  const here = await loadOwnLogos();
  // First what the team removed, which may make room.
  for (const l of here) {
    if (!l.team || logos.some((x) => x.id === l.id)) continue;
    if (l.sent) await saveOwnLogo({ ...l, team: undefined }).catch(() => {});
    else await dropOwnLogo(l.id);
  }
  for (const l of logos) {
    const mine = here.find((x) => x.id === l.id);
    if (mine) {
      if (mine.name !== l.name || mine.team?.by !== l.team.by || mine.team.mine !== l.team.mine) {
        // Here before the team had it, so it went from here and the answer got lost.
        await saveOwnLogo({ ...mine, name: l.name, team: l.team, sent: mine.sent || !mine.team }).catch(() => {});
      }
      continue;
    }
    const got = await call('/' + l.id, (b) => (isObj(b.logo) ? cleanUrl(b.logo.url) : null));
    // One that didn't come, or doesn't fit, is tried again the next time.
    if (got.ok) await saveOwnLogo({ ...l, url: got.value }).catch(() => {});
  }
}

/** Gets the team's new logos. A device where nobody signed in to the team's app never asks. */
export const checkLogos = (): Promise<void> =>
  inTurn(async () => {
    if (!usesTeam()) return;
    const a = await call('', cleanList);
    if (a.ok) await match(a.value);
    else if (a.status) localStorage.removeItem(LOGO_LEVEL);
  });

/** Sends one of this device's logos to the team. Says why in plain words if it didn't go; it's still here then. */
export const shareLogo = (l: LogoPic): Promise<string | undefined> =>
  inTurn(async () => {
    const body = JSON.stringify({ name: l.name, w: l.w, h: l.h, url: l.url });
    const a = await call('/' + l.id, (r) => cleanOne(r.logo), { method: 'PUT', headers: { 'content-type': 'application/json' }, body });
    if (!a.ok) return a.status === 409 ? 'This one was removed for the team before. Add the picture again.' : whyNot(a);
    // If this device is full, it's still the team's: the next look at the team's list marks it here.
    await saveOwnLogo({ ...l, name: a.value.name, team: a.value.team, sent: true }).catch(() => {});
    return undefined;
  });

/** Removes a logo for everyone, and here. There's no undo, so if someone else sent it, their device keeps a copy (`match`). */
export const removeLogoForTeam = (id: string): Promise<string | undefined> =>
  inTurn(async () => {
    const a = await call('/' + id, cleanList, { method: 'DELETE' });
    if (!a.ok) return whyNot(a);
    await dropOwnLogo(id);
    await match(a.value);
    return undefined;
  });
