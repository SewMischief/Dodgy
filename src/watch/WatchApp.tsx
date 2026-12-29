// The watcher page: a fan opens a link (or scans a QR code) and scouts any game on the schedule, with simple taps
// (who's out, and when) and short notes. Everything stays on their phone until they tap Send.
import { lazy, Suspense, useEffect, useState } from 'react';
import Head from './Head';
import { emptyCopy, nextStart, type WatchCopy, type WatchGame, type WatchPoint } from './copy';
import { unpackEvent, type WatchEvent } from './link';
import { Ic } from '../lib/lineIcons';

type View = { name: 'list' } | { name: 'game'; g: number } | { name: 'note' } | { name: 'qr' };

// The QR maker loads only when a watcher sends by QR codes.
// So does the field.
const FieldPic = lazy(() => import('./FieldPic'));
const QrSend = lazy(() => import('./QrSend'));

const devId = () => {
  let d = localStorage.getItem('dodgy-watch:dev');
  if (!d) localStorage.setItem('dodgy-watch:dev', (d = Math.random().toString(36).slice(2, 12)));
  return d;
};

export default function WatchApp() {
  const [ev, setEv] = useState<WatchEvent | null | undefined>();
  const [copy, setCopy] = useState<WatchCopy | null>(null);
  const [view, setView] = useState<View>({ name: 'list' });
  useEffect(() => {
    void unpackEvent(location.hash).then((e) => {
      setEv(e);
      if (!e) return;
      document.title = `Scout: ${e.n}`;
      const saved = localStorage.getItem('dodgy-watch:' + e.id);
      setCopy(saved ? (JSON.parse(saved) as WatchCopy) : emptyCopy(e.id, devId()));
    });
  }, []);
  const save = (c: WatchCopy) => {
    const next = { ...c, at: Date.now() };
    setCopy(next);
    localStorage.setItem('dodgy-watch:' + next.ev, JSON.stringify(next));
  };
  if (ev === undefined) return <p className="w-pad">Opening…</p>;
  if (!ev || !copy) return <p className="w-pad">This isn’t a Dodgy watcher link. Ask the coach to send it again.</p>;

  if (view.name === 'game') return <GameView ev={ev} copy={copy} g={view.g} onSave={save} onBack={() => setView({ name: 'list' })} />;
  if (view.name === 'qr') return <Suspense fallback={<p className="w-pad">Packing…</p>}><QrSend copy={copy} onBack={() => setView({ name: 'list' })} /></Suspense>;
  if (view.name === 'note') return <TeamNote ev={ev} copy={copy} onSave={save} onBack={() => setView({ name: 'list' })} />;

  const days = [...new Set(ev.g.map((g) => g[3]))];
  const done = copy.games.filter((g) => g.points.length || g.jumps.length).length;
  return (
    <div className="w-page">
      <Head title={ev.n} />
      <div className="w-intro">
        <p>Scouting for the coach. Pick a game, tap who’s out, and add notes. It all stays on your phone until you tap Send.</p>
        <input className="w-in" placeholder="Your name (so the coach knows who scouted)" value={copy.by} maxLength={60} onChange={(e) => save({ ...copy, by: e.target.value })} />
      </div>
      {days.map((d) => (
        <section key={d}>
          {d && <h2>{d}</h2>}
          {ev.g.filter((g) => g[3] === d).map((g) => {
            const mine = copy.games.find((x) => x.g === g[0]);
            return (
              <button key={g[0]} className="w-game" onClick={() => setView({ name: 'game', g: g[0] })}>
                <b>{ev.t[g[1]]?.[0]} vs {ev.t[g[2]]?.[0]}</b>
                <span>{[g[4], g[5], g[6]].filter(Boolean).join(' · ')}</span>
                {mine && (mine.points.length > 0 || mine.jumps.length > 0) && <em>{mine.points.length} points{mine.jumps.length ? `, ${mine.jumps.length} notes` : ''}</em>}
              </button>
            );
          })}
        </section>
      ))}
      <div className="w-bar">
        <button className="w-btn" onClick={() => setView({ name: 'note' })}><Ic n="note" /> Note about a team</button>
        <SendButton ev={ev} copy={copy} ready={done > 0 || copy.notes.length > 0} />
        <button className="w-btn w-qr" disabled={!(done > 0 || copy.notes.length > 0)} onClick={() => setView({ name: 'qr' })}><Ic n="qr" /> Send by QR codes (no signal needed)</button>
      </div>
    </div>
  );
}

function SendButton({ ev, copy, ready }: { ev: WatchEvent; copy: WatchCopy; ready: boolean }) {
  const [msg, setMsg] = useState('');
  const send = async () => {
    const name = `dodgy-watch-${(copy.by || 'watcher').replace(/[^\w-]+/g, '-')}-${ev.n.replace(/[^\w-]+/g, '-')}.json`;
    const file = new File([JSON.stringify(copy)], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Dodgy scouting' });
        setMsg('Sent. Thanks for scouting!');
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setMsg('Saved as a file. Send it to the coach (AirDrop, text, or email).');
  };
  return (
    <>
      <button className="w-btn w-primary" disabled={!ready} onClick={() => void send()}><Ic n="share" /> Send to the coach</button>
      {msg && <p className="w-msg" role="status">{msg}</p>}
    </>
  );
}

function TeamNote({ ev, copy, onSave, onBack }: { ev: WatchEvent; copy: WatchCopy; onSave: (c: WatchCopy) => void; onBack: () => void }) {
  const [team, setTeam] = useState(ev.t[0]?.[0] ?? '');
  const [text, setText] = useState('');
  return (
    <div className="w-page">
      <Head title="Note about a team" onBack={onBack} />
      <p>Tendencies, a player’s habits, or plans you overheard.</p>
      <select className="w-in" value={team} onChange={(e) => setTeam(e.target.value)}>
        {ev.t.map(([n]) => <option key={n}>{n}</option>)}
      </select>
      <textarea className="w-in" rows={5} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="What did you see?" />
      <button className="w-btn w-primary" disabled={!text.trim()} onClick={() => { onSave({ ...copy, notes: [...copy.notes, { team, text: text.trim(), at: Date.now() }] }); onBack(); }}>Save note</button>
      {copy.notes.length > 0 && (
        <ul className="w-list">
          {copy.notes.map((n) => <li key={n.at}><b>{n.team}:</b> {n.text}</li>)}
        </ul>
      )}
    </div>
  );
}

function GameView({ ev, copy, g, onSave, onBack }: { ev: WatchEvent; copy: WatchCopy; g: number; onSave: (c: WatchCopy) => void; onBack: () => void }) {
  const row = ev.g.find((x) => x[0] === g)!;
  const teams = [ev.t[row[1]], ev.t[row[2]]] as const;
  const game: WatchGame = copy.games.find((x) => x.g === g) ?? { g, teams: [teams[0]?.[0] ?? '?', teams[1]?.[0] ?? '?'], points: [], jumps: [] };
  const put = (next: WatchGame) => onSave({ ...copy, games: [...copy.games.filter((x) => x.g !== g), next] });
  const running = game.points.at(-1)?.win === undefined ? game.points.at(-1) : undefined;
  const [fix, setFix] = useState<[number, number] | null>(null);
  const [t0, setT0] = useState(() => Date.now());
  const [note, setNote] = useState('');
  const [jump, setJump] = useState<{ text: string; score: boolean; a: number; b: number } | null>(null);
  const shown = running?.start ?? fix ?? nextStart(game.points);
  const setPoint = (p: WatchPoint) => put({ ...game, points: [...game.points.slice(0, -1), p] });
  const bump = (side: 0 | 1, d: number) => {
    const s: [number, number] = [...shown];
    s[side] = Math.max(0, s[side] + d);
    if (running) setPoint({ ...running, start: s });
    else setFix(s);
  };
  const start = () => {
    put({ ...game, points: [...game.points, { start: shown, outs: [], notes: [] }] });
    setFix(null);
    setT0(Date.now());
  };
  const out = (side: 0 | 1, num: string) => {
    if (!running) return;
    const has = running.outs.some((o) => o.side === side && o.num === num);
    setPoint({ ...running, outs: has ? running.outs.filter((o) => !(o.side === side && o.num === num)) : [...running.outs, { side, num, s: Math.round((Date.now() - t0) / 100) / 10 }] });
  };
  const addNote = () => {
    if (!running || !note.trim()) return;
    setPoint({ ...running, notes: [...running.notes, note.trim()] });
    setNote('');
  };
  return (
    <div className="w-page">
      <Head title={`${teams[0]?.[0]} vs ${teams[1]?.[0]}`} onBack={onBack} />
      <div className="w-score" aria-label="Score at the start of the point">
        {([0, 1] as const).map((side) => (
          <div key={side}>
            <span>{teams[side]?.[0]}</span>
            <b>{shown[side]}</b>
            <span className="w-fix">
              <button aria-label="One less" onClick={() => bump(side, -1)}>−</button>
              <button aria-label="One more" onClick={() => bump(side, 1)}>+</button>
            </span>
          </div>
        ))}
      </div>
      <p className="w-small">Score at the start of {running ? 'this' : 'the next'} point. Fix it to match the scoreboard if it’s off.</p>

      {running && <p className="w-small">Point {game.points.length} is on. Tap a player when they’re out (tap again to undo).</p>}
      {ev.f && <Suspense fallback={null}><FieldPic field={ev.f} event={ev.id} /></Suspense>}
      {running ? (
        <>
          <div className="w-rosters">
            {([0, 1] as const).map((side) => (
              <div key={side}>
                <b>{teams[side]?.[0]}</b>
                {(teams[side]?.[1] ?? []).map(([num, short]) => {
                  const isOut = running.outs.some((o) => o.side === side && o.num === num);
                  return (
                    <button key={num + short} className={'w-player' + (isOut ? ' out' : '')} aria-pressed={isOut} onClick={() => out(side, num)}>
                      <b>{num}</b> {short}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="w-row">
            <input className="w-in" placeholder="Note on this point" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addNote()} />
            <button className="w-btn" disabled={!note.trim()} onClick={addNote}>Add</button>
          </div>
          {running.notes.map((n, i) => <p key={i} className="w-small"><Ic n="note" /> {n}</p>)}
          <div className="w-row">
            <button className="w-btn w-primary" onClick={() => setPoint({ ...running, win: 0 })}>{teams[0]?.[0]} won</button>
            <button className="w-btn w-primary" onClick={() => setPoint({ ...running, win: 1 })}>{teams[1]?.[0]} won</button>
          </div>
          <button className="w-btn" onClick={() => setPoint({ ...running, win: -1 })}>No score (time ran out)</button>
        </>
      ) : jump ? (
        <div className="w-jump">
          <b>Jump in here</b>
          <p className="w-small">A fresh note from right now. Nothing else is needed.</p>
          <textarea className="w-in" rows={4} maxLength={2000} value={jump.text} onChange={(e) => setJump({ ...jump, text: e.target.value })} placeholder="What’s happening?" />
          <label className="w-small"><input type="checkbox" checked={jump.score} onChange={(e) => setJump({ ...jump, score: e.target.checked })} /> Add the score I see</label>
          {jump.score && (
            <div className="w-row">
              <input className="w-in" type="number" min={0} max={99} value={jump.a} onChange={(e) => setJump({ ...jump, a: +e.target.value })} aria-label={teams[0]?.[0]} />
              <span>–</span>
              <input className="w-in" type="number" min={0} max={99} value={jump.b} onChange={(e) => setJump({ ...jump, b: +e.target.value })} aria-label={teams[1]?.[0]} />
            </div>
          )}
          <div className="w-row">
            <button className="w-btn" onClick={() => setJump(null)}>Cancel</button>
            <button className="w-btn w-primary" disabled={!jump.text.trim()} onClick={() => { put({ ...game, jumps: [...game.jumps, { at: Date.now(), text: jump.text.trim(), score: jump.score ? [Math.max(0, jump.a | 0), Math.max(0, jump.b | 0)] : undefined }] }); setJump(null); }}>Save note</button>
          </div>
        </div>
      ) : (
        <div className="w-row">
          <button className="w-btn w-primary w-big" onClick={start}>Point starts</button>
          <button className="w-btn w-big" onClick={() => setJump({ text: '', score: false, a: shown[0], b: shown[1] })}>Jump in here</button>
        </div>
      )}

      {(game.points.some((p) => p.win !== undefined) || game.jumps.length > 0) && (
        <ul className="w-list">
          {game.points.filter((p) => p.win !== undefined).map((p, i) => (
            <li key={'p' + i}>Point {i + 1} · started {p.start[0]}–{p.start[1]} · {p.outs.length} out · {p.win === -1 ? 'no score' : `${teams[p.win!]?.[0]} won`}</li>
          ))}
          {game.jumps.map((j) => <li key={j.at}><Ic n="note" /> {j.score ? `(${j.score[0]}–${j.score[1]}) ` : ''}{j.text}</li>)}
        </ul>
      )}
    </div>
  );
}
