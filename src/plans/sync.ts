// Team plans: what this device has, what the team has, and what is still waiting to be sent.
//
// - A teammate's plan is always kept whole, as a layout of its own (lib/teamCopy.ts), never mixed into yours. A newer one
//   takes its place only when someone taps for it, and never while the copy is open on the field, which would then save the
//   old one over it. Anything you changed on that copy is kept first, as your own layout.
// - A plan you send is written down here first, so no signal never loses it. It waits for you: if someone else signs in
//   here, it's never sent as theirs.
// - Each save names the version it started from. If someone saved in between, the team keeps theirs, and yours goes up as
//   your own plan, so neither is lost.
// - Parts, or single lines in them, can be left out of a plan. A plan of your own then goes without them. The Game plan is
//   everyone's, so it keeps the ones it had, and any part the layout replacing it has nothing in: the team's are fetched just before the save and go up with it.
// - A layout has a different id on every device, so the field's shared id is the one from the first send. Devices that
//   open the plan remember it, and a first send looks for the same bunkers in the list before starting a new one.
import type { PlansApi } from './api.ts';
import { canChange, hashOf, isMine, MAX, needsOf, tooNew, type PlanBody, type PlanInfo, type PlanList } from './format.ts';
import { cleanSkips, skipText, type Skip } from './parts.ts';
import { RELEASE } from '../lib/version.ts';
import { isTeamCopy, teamCopyId } from '../lib/teamCopy.ts';

/** Saved values by name. */
export interface Kv {
  get: <T>(key: string) => Promise<T | undefined>;
  set: (key: string, value: unknown) => Promise<void>;
  del: (key: string) => Promise<void>;
  /** Everything whose name starts this way. */
  all: <T>(prefix: string) => Promise<T[]>;
}

/** A layout's part of a plan, as `read` gives it: what's drawn, ready to compare, send, or write to another layout. */
export interface Drawing {
  name: string;
  /** The bunkers' fingerprint, or '' for a field with no bunkers (they would all look the same). */
  fingerprint: string;
  content: unknown;
}

export interface Fields {
  read: (id: string) => Promise<Drawing | undefined>;
  /** Writes a drawing over a layout (its own personal notes stay), or makes the layout, with the personal notes of `notesOf`. */
  write: (id: string, name: string, content: unknown, notesOf?: string) => Promise<void>;
  /** Whether a layout has personal notes, which `read` leaves out. */
  personal: (id: string) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
  newId: () => string;
  /** Checks a plan that came from the team. Throws, in plain words, if it can't be opened. */
  open: (data: unknown) => unknown;
  /** Turns a drawing into what is sent. */
  pack: (content: unknown) => unknown;
  /** Whether a drawing has something that could be left out. */
  has: (content: unknown, what: Skip) => boolean;
  /** What a save of the Game plan leaves as the team has it (parts.ts). */
  gameSkips: (content: unknown, out: Skip[], fromOwn: boolean) => Skip[];
  /** A drawing (or a packed one) without some things, or with those as `keep` has them. */
  without: (content: unknown, out: Skip[], keep?: unknown) => unknown;
}

/** Ties a layout on this device to a team plan. */
export interface Link {
  id: string;
  local: string;
  /** The version this device has. */
  base: number;
  /** The team's drawing at that version. */
  hash: string;
  /** This device's drawing when it was sent, where that differs from the team's: parts were left out. */
  seen?: string;
  /** Your own layout this plan was first sent from, when a newer one from your other device is here as a copy. */
  from?: string;
  /** What the plan goes without. */
  leftOut?: Skip[];
  layout: string;
  /** Someone removed the plan. */
  gone?: true;
  info: PlanInfo;
}

/** A plan waiting to be sent. */
export interface Item {
  seq: number;
  /** Who sent it (the list's `me`). */
  by: string;
  id: string;
  local: string;
  game: boolean;
  name: string;
  layoutName: string;
  drawing: Drawing;
  data: unknown;
  leftOut: Skip[];
  /** The team's drawing, when it keeps the parts left out. */
  whole?: { content: unknown; data: unknown; leftOut: Skip[] };
  /** The version to change; left out, it's the one this device has. */
  base?: number;
  /** Set at the first try. A second try sends exactly the same, so one save never lands twice. */
  body?: PlanBody;
  /** Already moved to a plan of its own once, so a second clash is a refusal, not a loop. */
  moved?: true;
  /** Why the team's app refused it. */
  refused?: string;
}

export interface Saved extends PlanList {
  /** When the list last came. */
  at: number;
}

export type Reach = 'ok' | 'away' | 'signed-out' | 'not-allowed';

export interface State {
  list: Saved | null;
  /** How the last look went. */
  reach: Reach | null;
  links: Link[];
  waiting: Item[];
  /** Things to tell the person, until they close them. */
  told: string[];
  /** Plans that couldn't be opened, by id: which version, and which Dodgy tried. */
  bad: Record<string, string>;
}

interface Deps {
  api: PlansApi;
  /** Links live beside the layouts, so a backup keeps the two together. */
  beside: Kv;
  /** The list and what's waiting stay out of backups. */
  own: Kv;
  fields: Fields;
  uuid?: () => string;
  now?: () => number;
  /** Told after every change. */
  changed?: (s: State) => void;
}

const LINK = 'team-plan:';
const SHARED = 'team-field:';
const ITEM = 'send:';

/** What a plan says it goes without. */
const leftOutOf = (data: unknown) => cleanSkips((data as { leftOut?: unknown } | null)?.leftOut);

/** Whether this Dodgy already tried this version of a plan and couldn't open it. A newer version, or a newer Dodgy, tries again. */
export const cantOpen = (s: Pick<State, 'bad'>, p: PlanInfo) => s.bad[p.id] === triedOf(p);
const triedOf = (p: PlanInfo) => `${p.version} ${RELEASE}`;

/** Plans the team has that this device doesn't, or has an older one of. Yours count only once this device has them. One that can't be opened is no use to get. */
export function newer(s: Pick<State, 'list' | 'links' | 'bad'>): PlanInfo[] {
  if (!s.list) return [];
  const { me, plans } = s.list;
  const have = new Map(s.links.map((l) => [l.id, l]));
  return plans.filter((p) => {
    if (cantOpen(s, p)) return false;
    const l = have.get(p.id);
    return l ? p.version > l.base : !isMine(p, me);
  });
}

/** What a layout has to do with the team's plans. */
export interface About {
  /** The plan this layout is: your own that you sent from it, or the team copy itself. */
  link?: Link;
  /** Whether this person may save that plan. */
  canSave: boolean;
  /** Changed here since it was sent or opened. */
  changed: boolean;
  /** A newer one from your other device is here: this layout is the older one. */
  older: boolean;
  /** The team has a newer one, so a save from here would only start a clash. */
  behind: boolean;
  waiting?: Item;
  /** What's drawn here now, and what was left out of it the last time. */
  content?: unknown;
  leftOut: Skip[];
  /** The Game plan the team already has for this field. */
  game?: PlanInfo;
}

export function makePlans({ api, beside, own, fields, uuid = () => crypto.randomUUID(), now = Date.now, changed }: Deps) {
  let reach: Reach | null = null;
  // One job at a time: a list asked for before a save lands must never be read after it.
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
    const run = last.then(job, job).finally(tell);
    last = run.catch(() => {});
    return run;
  };

  const links = () => beside.all<Link>(LINK);
  const linkOf = (id: string) => beside.get<Link>(LINK + id);
  const saveLink = (l: Link) => beside.set(LINK + l.id, l);
  const items = async () => (await own.all<Item>(ITEM)).sort((a, b) => a.seq - b.seq);
  const itemKey = (i: Item) => ITEM + String(i.seq).padStart(16, '0');
  const saveItem = (i: Item) => own.set(itemKey(i), i);
  const dropItem = (i: Item) => own.del(itemKey(i));
  const list = () => own.get<Saved>('list');
  /** What the signed-in person has waiting. Someone else's waits for them. */
  const mine = async () => {
    const me = (await list())?.me;
    return (await items()).filter((i) => i.by === me);
  };

  /** Copies open on the field, and the write going on now, which opening one waits for. */
  const held = new Map<string, number>();
  let writing: Promise<unknown> = Promise.resolve();
  const unlessOpen = async (local: string, job: () => Promise<void>): Promise<boolean> => {
    if (held.has(local)) return false;
    writing = job();
    await writing;
    return true;
  };
  const say = async (text: string) => {
    const told = (await own.get<string[]>('told')) ?? [];
    if (!told.includes(text)) await own.set('told', [...told, text]);
  };

  async function state(): Promise<State> {
    const [l, ls, w, told, bad] = await Promise.all([list(), links(), items(), own.get<string[]>('told'), own.get<State['bad']>('bad')]);
    return { list: l ?? null, reach, links: ls, waiting: w, told: told ?? [], bad: bad ?? {} };
  }
  async function tell() {
    if (changed) changed(await state());
  }

  /** Takes in a list: a plan that isn't on it any more was removed. */
  async function takeIn(l: PlanList) {
    reach = 'ok';
    await own.set('list', { ...l, at: now() } satisfies Saved);
    const on = new Map(l.plans.map((p) => [p.id, p]));
    for (const link of await links()) {
      const p = on.get(link.id);
      if (!p && !isTeamCopy(link.local)) await beside.del(LINK + link.id); // your own layout stays; sending it again starts a new plan
      else if (!p !== !!link.gone) await saveLink({ ...link, gone: p ? undefined : true });
    }
  }
  async function look(): Promise<Reach> {
    const a = await api.list();
    if (a.ok) await takeIn(a.value);
    else reach = a.status === 401 ? 'signed-out' : a.status === 403 ? 'not-allowed' : 'away';
    return reach!;
  }

  /** The field's shared id: remembered here, else the same bunkers in the team's list (its Game plan first, then the oldest), else this layout's own. */
  async function sharedId(local: string, fingerprint: string): Promise<string> {
    const known = (await links()).find((l) => l.local === local)?.layout ?? (await beside.get<string>(SHARED + local));
    if (known) return known;
    const same = fingerprint ? ((await list())?.plans ?? []).filter((p) => p.layoutVersion === fingerprint) : [];
    same.sort((a, b) => Number(b.game) - Number(a.game) || a.at - b.at || (a.id < b.id ? -1 : 1));
    return same[0]?.layout ?? local.slice(0, MAX.layout);
  }

  /** Puts a plan in its team copy. Changes made here on the old copy are kept first. An open copy stays as it is: no. */
  function writeCopy(p: PlanInfo, content: unknown, leftOut: Skip[]): Promise<boolean> {
    const local = teamCopyId(p.id);
    return unlessOpen(local, async () => {
      const before = await linkOf(p.id);
      await keepChanges(p.id, content);
      await fields.write(local, copyName(p), content);
      const got = await fields.read(local);
      const from = before && (isTeamCopy(before.local) ? before.from : before.local);
      await saveLink({ id: p.id, local, base: p.version, hash: hashOf(got?.content), leftOut, layout: p.layout, info: p, ...(from && { from }) });
    });
  }

  /** Changes made here on a team copy move to a layout of your own, before the copy is replaced or deleted. */
  async function keepChanges(id: string, next?: unknown) {
    const local = teamCopyId(id);
    const old = await fields.read(local);
    const link = await linkOf(id);
    if (!old) return;
    const changed = hashOf(old.content) !== link?.hash && (next === undefined || hashOf(old.content) !== hashOf(next));
    // Personal notes stay on a copy that's replaced, and would go with one that's deleted.
    const notes = next === undefined && (await fields.personal(local));
    if (!changed && !notes) return;
    const name = `${old.name} (${changed ? 'my changes' : 'my notes'})`;
    const id2 = fields.newId();
    await fields.write(id2, name, old.content, next === undefined ? local : undefined);
    if (link) await beside.set(SHARED + id2, link.layout);
    await say(changed ? `You had changed “${old.name}” on this device. Your changes are kept in Fields as “${name}”.` : `You had notes of your own on “${old.name}”. They’re kept in Fields as “${name}”.`);
  }

  async function sendAll(): Promise<void> {
    // Always looks first: who is signed in now decides which ones may go.
    if (!(await items()).some((i) => !i.refused) || (await look()) !== 'ok') return;
    for (;;) {
      const next = (await mine()).find((i) => !i.refused);
      if (!next) return;
      let item = next;
      if (!item.body) {
        const base = item.base ?? (await linkOf(item.id))?.base ?? 0;
        if (item.game && base && item.leftOut.length) {
          const a = await api.get(item.id);
          if (a.ok) {
            // Parts it can't read here would be lost without a word, so nothing is sent.
            try {
              if (tooNew(a.value.plan.needs)) throw new Error('newer');
              const theirs = fields.open(a.value.data);
              const still = leftOutOf(a.value.data).filter((p) => item.leftOut.includes(p));
              item = { ...item, whole: { content: fields.without(item.drawing.content, item.leftOut, theirs), data: fields.without(item.data, item.leftOut, theirs), leftOut: still } };
            } catch {
              await saveItem({ ...item, refused: 'The Game plan there now needs a newer Dodgy. Update Dodgy first.' });
              continue;
            }
          } else if (a.status === 0 || a.status === 401) {
            reach = a.status ? 'signed-out' : 'away';
            return;
          } // anything else, the save itself gets the same answer
        }
        item = { ...item, body: await bodyOf(item, base) };
        await saveItem(item);
      }
      const a = await api.put(item.id, item.body!);
      if (a.ok) await landed(item, a.value);
      else if (a.status === 0 || a.status === 401) {
        reach = a.status ? 'signed-out' : 'away';
        return;
      } else if (a.status === 409 && !item.moved) await clash(item, a.plan);
      else {
        await saveItem({ ...item, body: undefined, refused: a.error || (a.status === 413 ? 'It’s too big to send.' : 'The team’s app didn’t take it.') });
        // What this person may do changed since the look: look again, so Send goes away if it should.
        if (a.status === 403 && (await look()) !== 'ok') return;
      }
    }
  }

  /** What this save really goes without: a part with nothing in it here isn't missing. Names stay named, so they start off the next time too. */
  const goesWithout = (i: Item) => i.whole?.leftOut ?? i.leftOut.filter((p) => p === 'names' || fields.has(i.drawing.content, p));

  async function bodyOf(i: Item, base: number): Promise<PlanBody> {
    const out = goesWithout(i);
    const data = i.whole?.data ?? fields.without(i.data, out);
    return {
      layout: await sharedId(i.local, i.drawing.fingerprint),
      layoutName: i.layoutName,
      layoutVersion: i.drawing.fingerprint || 'empty',
      name: i.name,
      needs: needsOf(data),
      data: out.length ? { ...(data as object), leftOut: out } : data,
      base,
      ...(i.game && !base && { game: true as const }),
    };
  }

  async function landed(item: Item, p: PlanInfo) {
    await beside.set(SHARED + item.local, p.layout);
    const leftOut = goesWithout(item);
    const content = item.whole?.content ?? fields.without(item.drawing.content, leftOut);
    if (p.game && item.local !== teamCopyId(p.id)) await writeCopy(p, content, leftOut); // open right now: it's offered as newer instead
    else {
      // Sent from your own layout again: the copy that came from your other device has done its job.
      const before = await linkOf(p.id);
      const copy = teamCopyId(p.id);
      if (before?.local === copy && item.local !== copy)
        await unlessOpen(copy, async () => {
          await keepChanges(p.id);
          await fields.remove(copy);
        });
      await saveLink({ id: p.id, local: item.local, base: p.version, hash: hashOf(content), seen: hashOf(item.drawing.content), leftOut, layout: p.layout, info: p });
    }
    await dropItem(item);
    const l = await list();
    if (l) await own.set('list', { ...l, plans: [...l.plans.filter((x) => x.id !== p.id), p] });
  }

  /** Someone saved it first, removed it, or already made the Game plan: theirs stays, and yours goes up as your own plan. */
  async function clash(item: Item, theirs: PlanInfo | null | undefined) {
    const id = uuid();
    let local = item.local;
    // Later saves of the same plan, still waiting behind this one, follow it.
    const after = (await mine()).filter((i) => i.id === item.id && i.seq > item.seq);
    if (isTeamCopy(local)) {
      // The team copy goes on following the team's plan, so yours moves to a layout of its own.
      local = fields.newId();
      const newest = after.at(-1) ?? item;
      await fields.write(local, `${item.drawing.name} (mine)`, newest.drawing.content);
      const link = await linkOf(item.id);
      if (link) await saveLink({ ...link, hash: hashOf(newest.drawing.content), seen: undefined });
    } else if (!item.game) await beside.del(LINK + item.id);
    await beside.set(SHARED + local, item.body!.layout);
    const name = item.game ? 'My plan' : item.name;
    await saveItem({ ...item, id, local, name, game: false, base: 0, body: undefined, whole: undefined, moved: true });
    for (const i of after) await saveItem({ ...i, id, local, name, game: false, base: undefined });
    const what = item.game ? 'the Game plan' : `“${item.name}”`;
    await say(theirs ? `${theirs.by} saved ${what} before yours got there. Theirs is kept, and yours was sent as your own plan.` : `${item.game ? 'The Game plan' : what} was removed. Yours was sent as a new plan of your own.`);
  }

  /** Gets a plan from the team and puts it on this device. */
  async function fetchOne(id: string): Promise<boolean> {
    const a = await api.get(id);
    if (!a.ok) {
      if (a.status === 404) {
        const link = await linkOf(id);
        if (link) await saveLink({ ...link, gone: true });
      } else if (a.status !== 403) reach = a.status === 401 ? 'signed-out' : 'away';
      return false;
    }
    const { plan, data } = a.value;
    if (tooNew(plan.needs)) return false;
    try {
      const before = await linkOf(id);
      const old = before && (await fields.read(before.local));
      const content = fields.open(data);
      const out = leftOutOf(data);
      if (!(await writeCopy(plan, content, out))) return false;
      const lost = out.filter((p) => old && fields.has(old.content, p) && !fields.has(content, p));
      if (lost.length) await say(`${plan.by} left ${skipText(lost)} out of the newer “${plan.name}”, so the copy here doesn’t have that any more.`);
      return true;
    } catch (e) {
      await own.set('bad', { ...(await own.get<State['bad']>('bad')), [id]: triedOf(plan) });
      await say(`“${plan.name}” by ${plan.by} couldn’t be opened. ${e instanceof Error ? e.message : ''}`.trim());
      return false;
    }
  }

  return {
    state,
    /** Keeps a team copy as it is while it's open on the field. Wait for `ready` before reading it. */
    hold(local: string): { ready: Promise<void>; release: () => void } {
      held.set(local, (held.get(local) ?? 0) + 1);
      return {
        ready: writing.then(() => {}, () => {}),
        release: () => void (held.get(local)! > 1 ? held.set(local, held.get(local)! - 1) : held.delete(local)),
      };
    },
    /** Sends what's waiting, then looks for newer plans. Changes nothing you can see on a field. */
    check: () => inTurn(async () => (await sendAll(), await look())),
    sendWaiting: () => inTurn(sendAll),

    /** Gets every newer plan. What this device still has waiting for a plan goes first. */
    update: () =>
      inTurn(async () => {
        await sendAll();
        if ((await look()) !== 'ok') return 0;
        const busy = new Set((await mine()).filter((i) => !i.refused).map((i) => i.id));
        let n = 0;
        for (const p of newer(await state())) {
          if (tooNew(p.needs) || busy.has(p.id)) continue;
          if (await fetchOne(p.id)) n++;
          else if (reach !== 'ok') break;
        }
        return n;
      }),

    /** The layout to open for a plan, fetched first if this device doesn't have it or has an older one. With no signal, the one it has. */
    open: (id: string) =>
      inTurn(async (): Promise<string | undefined> => {
        const have = await linkOf(id);
        const here = !!have && !!(await fields.read(have.local));
        const old = newer(await state()).some((p) => p.id === id) && !(await mine()).some((i) => i.id === id && !i.refused);
        if (here && !old) return have.local;
        if (await fetchOne(id)) return (await linkOf(id))?.local;
        return here ? have.local : undefined;
      }),

    async about(local: string): Promise<About> {
      const s = await state();
      const linked = s.links.filter((l) => l.local === local || (l.from === local && !l.gone));
      const link = linked.find((l) => s.list && canChange(l.info, s.list)) ?? linked[0];
      const older = !!link && link.local !== local;
      const drawing = await fields.read(local);
      const canSave = !!s.list && !!link && !link.gone && canChange(link.info, s.list);
      const shared = drawing && (await sharedId(local, drawing.fingerprint));
      const waiting = s.waiting.filter((i) => i.local === local && i.by === s.list?.me).pop();
      return {
        link,
        canSave,
        older,
        changed: !!link && !older && !!drawing && hashOf(drawing.content) !== (link.seen ?? link.hash),
        behind: !!link && !!s.list?.plans.some((p) => p.id === link.id && p.version > link.base),
        waiting,
        content: drawing?.content,
        // Bunker names are normally a coach's call (Goldy, Dec 26), so they start off, on the Game plan every time.
        leftOut: waiting?.leftOut ?? (link && !link.info.game ? link.leftOut : undefined) ?? [...(link?.leftOut ?? []).filter((x) => x !== 'names'), 'names'],
        game: s.list?.plans.find((p) => p.game && p.layout === shared),
      };
    },

    /** Sends a layout: as your own plan (the same one each time), or as the team's Game plan. */
    send: (local: string, as: 'own' | 'game', name: string, over?: PlanInfo, leave: Skip[] = []) =>
      inTurn(async function again(): Promise<void> {
        const drawing = await fields.read(local);
        if (!(await list())) await look();
        const who = await list();
        if (!drawing || !who) return;
        const data = fields.pack(drawing.content);
        // A whole part stays named even with nothing in it here, so a Game plan keeps its names when nobody switched them on.
        const leftOut = (as === 'game' ? fields.gameSkips(drawing.content, leave, !isTeamCopy(local)) : leave).filter((p) => !p.includes(':') || fields.has(drawing.content, p));
        if (new TextEncoder().encode(JSON.stringify(fields.without(data, leftOut))).length > MAX.data) return void (await say('That plan is too big to send. Delete some lines or notes and try again.'));
        const link = (await links()).find((l) => (l.local === local || l.from === local) && !l.gone && (as === 'game' ? l.info.game : isMine(l.info, who.me)));
        const queue = await mine();
        // A plan sent with no signal and sent again: still the same plan.
        const before = queue.filter((i) => i.local === local && i.game === (as === 'game'));
        const id = link?.id ?? over?.id ?? before[0]?.id ?? uuid();
        const same = queue.filter((i) => i.id === id);
        // One that was never tried is replaced. One that was may have landed, so this one follows it and starts from there.
        for (const i of same) if (!i.body) await dropItem(i);
        const tried = same.some((i) => i.body);
        const item: Item = {
          seq: Math.max(now(), ...(await items()).map((i) => i.seq + 1)),
          by: who.me,
          id,
          local,
          game: as === 'game',
          layoutName: (link && isTeamCopy(local) ? link.info.layoutName : drawing.name).slice(0, MAX.layoutName),
          name: (name.trim() || 'Plan').slice(0, MAX.name),
          drawing,
          data,
          leftOut,
          base: link || tried ? undefined : over?.version,
        };
        await saveItem(item);
        await tell(); // before the sending, which can take a while and be cut off
        if ((await look()) === 'ok' && (await list())!.me !== who.me) {
          // Someone else signed in since the last look, and this is theirs.
          await dropItem(item);
          return again();
        }
        await sendAll();
      }),

    /** Stops trying to send a refused plan. The layout stays. */
    forget: (seq: number) =>
      inTurn(async () => {
        for (const i of await items()) if (i.seq === seq) await dropItem(i);
      }),

    /** Your own layout to draw on, starting from a teammate's plan. */
    copyForMe: (local: string) =>
      inTurn(async (): Promise<string | undefined> => {
        const d = await fields.read(local);
        if (!d) return undefined;
        const id = fields.newId();
        await fields.write(id, `${d.name} (mine)`, d.content);
        const link = (await links()).find((l) => l.local === local);
        if (link) await beside.set(SHARED + id, link.layout);
        return id;
      }),

    /** Takes a plan down for the whole team. */
    remove: (p: PlanInfo) =>
      inTurn(async () => {
        const a = await api.remove(p.id, p.version);
        if (a.ok) {
          for (const i of await items()) if (i.id === p.id) await dropItem(i);
          await takeIn(a.value);
          await clear(p.id);
        } else if (a.status === 409) {
          await look();
          await say(`${a.plan?.by ?? 'Someone'} changed “${p.name}” just now, so it wasn’t removed. Look at the newer one first.`);
        } else await say(a.status ? a.error || `“${p.name}” couldn’t be removed.` : 'No signal, so nothing was removed. Try again when you have some.');
      }),

    /** Deletes the copy of a plan that was removed. */
    clear: (id: string) => inTurn(() => clear(id)),
    hush: () => inTurn(() => own.del('told')),
  };

  async function clear(id: string) {
    const link = await linkOf(id);
    const drop = () => beside.del(LINK + id);
    // Any other layout isn't this plan's copy: your own, or a teammate's plan you sent as yours.
    if (!link || link.local !== teamCopyId(id)) return drop();
    // Open right now: it stays, marked as removed, and can be deleted from Team plans.
    await unlessOpen(link.local, async () => {
      await keepChanges(id);
      await fields.remove(link.local);
      await drop();
    });
  }
}

export type Plans = ReturnType<typeof makePlans>;
/** What a team copy is called on this device. */
export const copyName = (p: Pick<PlanInfo, 'game' | 'name' | 'layoutName'>) => `${p.layoutName}: ${p.game ? 'Game plan' : p.name}`;
