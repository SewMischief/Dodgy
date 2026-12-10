import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { BunkerType, Layout, PlacedBunker, Settings, Zone } from '../lib/types';
import { FIELD_LENGTH } from '../lib/types';
import { loadLayout, newId, saveLayout } from '../lib/store';
import { ORIENTATION_LABEL, displayName, footprintRadius, typeById } from '../lib/library';
import { duplicateBunker, freeSpot, makeBunker, normRot, removeBunker, updateBunker } from '../lib/edit';
import { layoutToCode, shareLayoutFile } from '../lib/share';
import FieldCanvas, { type FieldApi, type Selection } from './FieldCanvas';
import BunkerIcon from './BunkerIcon';
import { Sheet, TextPrompt, Toast } from './Sheet';

const View3D = lazy(() => import('./View3D'));

type Snapshot = Pick<Layout, 'bunkers' | 'zones'>;
const ZONE_COLORS = ['#ffd24a', '#4ad7ff', '#ff6b9a', '#9bff6b', '#c49bff'];

interface Props {
  layoutId: string;
  library: BunkerType[];
  settings: Settings;
  onSettings: (p: Partial<Settings>) => void;
  onBack: () => void;
}

export default function Editor({ layoutId, library, settings, onSettings, onBack }: Props) {
  const [layout, setLayout] = useState<Layout | null>(null);
  const [selected, setSelected] = useState<Selection>(null);
  const [mode, setMode] = useState<'edit' | 'zone'>('edit');
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<null | { kind: 'rename' } | { kind: 'zoneName'; points: number[] } | { kind: 'renameZone'; id: string }>(null);
  const [menu, setMenu] = useState<null | 'more' | 'share'>(null);
  const [view3d, setView3d] = useState<null | { x: number; y: number }>(null);
  const [ghost, setGhost] = useState<null | { typeId: string; x: number; y: number }>(null);
  const [icons, setIcons] = useState<Record<string, string>>({});
  const fieldRef = useRef<FieldApi>(null);
  const dragStartSnap = useRef<Snapshot | null>(null);
  const toastTimer = useRef<number>(0);

  // Cartoon 3D pictures for the sidebar, drawn once the editor is up.
  useEffect(() => {
    let alive = true;
    const h = window.setTimeout(() => {
      void import('../lib/icons3d')
        .then((m) => m.renderBunkerIcons(library))
        .then((r) => alive && setIcons(r))
        .catch(() => {});
    }, 300);
    return () => {
      alive = false;
      window.clearTimeout(h);
    };
  }, [library]);

  useEffect(() => {
    void loadLayout(layoutId).then((l) => setLayout(l ?? null));
  }, [layoutId]);

  // Auto-save quietly on every change, so nothing is lost if Safari closes.
  useEffect(() => {
    if (!layout) return;
    const h = window.setTimeout(() => void saveLayout(layout), 300);
    return () => window.clearTimeout(h);
  }, [layout]);

  const flash = (text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  };

  // The newest layout, so changes made in quick succession never work on stale data.
  const layoutRef = useRef<Layout | null>(null);
  layoutRef.current = layout;
  const put = (l: Layout) => {
    layoutRef.current = l;
    setLayout(l);
  };

  /** Apply a change and remember the previous state for Undo. */
  const commit = useCallback((fn: (l: Layout) => Layout, before?: Snapshot) => {
    const l = layoutRef.current;
    if (!l) return;
    const next = fn(l);
    if (next === l && !before) return;
    setPast((p) => [...p.slice(-99), before ?? { bunkers: l.bunkers, zones: l.zones }]);
    setFuture([]);
    put({ ...next, updatedAt: Date.now() });
  }, []);

  /** Live change during a drag: no Undo step until the finger lifts. */
  const live = useCallback((fn: (l: Layout) => Layout) => {
    const l = layoutRef.current;
    if (!l) return;
    if (!dragStartSnap.current) dragStartSnap.current = { bunkers: l.bunkers, zones: l.zones };
    put(fn(l));
  }, []);

  const finishLive = useCallback((fn: (l: Layout) => Layout) => {
    const before = dragStartSnap.current ?? undefined;
    dragStartSnap.current = null;
    commit(fn, before);
  }, [commit]);

  const undo = () => {
    if (!layout || past.length === 0) return;
    const prev = past[past.length - 1];
    setFuture((f) => [{ bunkers: layout.bunkers, zones: layout.zones }, ...f]);
    setPast((p) => p.slice(0, -1));
    setLayout({ ...layout, ...prev, updatedAt: Date.now() });
    setSelected(null);
  };
  const redo = () => {
    if (!layout || future.length === 0) return;
    const nxt = future[0];
    setPast((p) => [...p, { bunkers: layout.bunkers, zones: layout.zones }]);
    setFuture((f) => f.slice(1));
    setLayout({ ...layout, ...nxt, updatedAt: Date.now() });
    setSelected(null);
  };

  const onBunkerChange = useCallback(
    (id: string, patch: Partial<PlacedBunker>, final: boolean) => {
      const fn = (l: Layout) => updateBunker(l, id, patch, settings.mirror);
      if (final) finishLive(fn);
      else live(fn);
    },
    [settings.mirror, live, finishLive],
  );

  const onZoneMove = useCallback(
    (id: string, points: number[], final: boolean) => {
      const fn = (l: Layout) => ({ ...l, zones: l.zones.map((z) => (z.id === id ? { ...z, points } : z)) });
      if (final) finishLive(fn);
      else live(fn);
    },
    [live, finishLive],
  );

  const addBunker = (type: BunkerType, x: number, y: number) => {
    const made = makeBunker(type, x, y, settings);
    commit((l) => ({ ...l, bunkers: [...l.bunkers, ...made] }));
    setSelected({ kind: 'bunker', id: made[0].id });
    setMode('edit');
  };

  // ---- Tray: tap to add in the middle of the view, or drag a bunker onto the field ----
  const trayDrag = useRef<null | { typeId: string; sx: number; sy: number; active: boolean; id: number }>(null);
  const onTrayDown = (e: React.PointerEvent, typeId: string) => {
    trayDrag.current = { typeId, sx: e.clientX, sy: e.clientY, active: false, id: e.pointerId };
  };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = trayDrag.current;
      if (!d || e.pointerId !== d.id) return;
      if (!d.active && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 10) d.active = true;
      if (d.active) setGhost({ typeId: d.typeId, x: e.clientX, y: e.clientY });
    };
    const up = (e: PointerEvent) => {
      const d = trayDrag.current;
      if (!d || e.pointerId !== d.id) return;
      trayDrag.current = null;
      setGhost(null);
      const type = typeById(library, d.typeId);
      if (!type) return;
      if (d.active) {
        const p = fieldRef.current?.clientToField(e.clientX, e.clientY);
        if (p && p[0] >= 0 && p[0] <= FIELD_LENGTH) addBunker(type, p[0], p[1]);
      } else {
        const c = fieldRef.current?.visibleCenter() ?? [FIELD_LENGTH / 4, 60];
        const cur = layoutRef.current;
        const [fx, fy] = cur ? freeSpot(cur, library, type, c[0], c[1], settings.snap ? settings.snapStep : 5) : c;
        addBunker(type, fx, fy);
      }
    };
    const cancel = (e: PointerEvent) => {
      if (trayDrag.current?.id === e.pointerId && !trayDrag.current.active) trayDrag.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  });

  if (!layout) {
    return (
      <div className="loading">
        <p>Loading layout…</p>
        <button className="btn" onClick={onBack}>Back</button>
      </div>
    );
  }

  const selBunker = selected?.kind === 'bunker' ? layout.bunkers.find((b) => b.id === selected.id) : undefined;
  const selType = selBunker ? typeById(library, selBunker.typeId) : undefined;
  const selZone = selected?.kind === 'zone' ? layout.zones.find((z) => z.id === selected.id) : undefined;
  const trayTypes = library.filter((t) => t.id !== 'startbase');

  const save = async () => {
    const l = { ...layout, savedAt: Date.now() };
    setLayout(l);
    await saveLayout(l);
    flash('Saved on this iPad');
  };

  const copyCode = async () => {
    const code = layoutToCode(layout);
    try {
      await navigator.clipboard.writeText(code);
      flash('Layout code copied');
    } catch {
      flash('Could not copy. Try Share as file.');
    }
    setMenu(null);
  };

  const ghostType = ghost ? typeById(library, ghost.typeId) : undefined;
  const ghostPx = ghostType ? footprintRadius(ghostType, 'upright') * 2 * (fieldRef.current?.pxPerFt() ?? 5) : 0;

  return (
    <div className="editor">
      <header className="topbar">
        <button className="btn" onClick={onBack}>‹ Layouts</button>
        <button className="title-btn" onClick={() => setPrompt({ kind: 'rename' })} title="Rename">
          {layout.name}
        </button>
        <div className="row gap-s">
          <button className="btn icon" onClick={undo} disabled={past.length === 0} aria-label="Undo">↶</button>
          <button className="btn icon" onClick={redo} disabled={future.length === 0} aria-label="Redo">↷</button>
          <Toggle on={settings.snap} label="Snap" onClick={() => onSettings({ snap: !settings.snap })} />
          <Toggle on={settings.mirror} label="Mirror" onClick={() => onSettings({ mirror: !settings.mirror })} />
          <Toggle on={mode === 'zone'} label="Zone" onClick={() => { setMode(mode === 'zone' ? 'edit' : 'zone'); setSelected(null); }} />
          <button className="btn accent" onClick={() => setView3d({ x: 12, y: 60 })}>3D</button>
          <button className="btn primary" onClick={() => void save()}>Save</button>
          <button className="btn icon" onClick={() => setMenu('more')} aria-label="More">⋯</button>
        </div>
      </header>

      <div className="editor-body">
        <aside className="tray" aria-label="Bunkers">
          {trayTypes.map((t) => (
            <button key={t.id} className="tray-item" onPointerDown={(e) => onTrayDown(e, t.id)} title={t.standard}>
              {icons[t.id] ? <img className="tray-img" src={icons[t.id]} alt="" draggable={false} /> : <BunkerIcon t={t} size={52} byType={settings.colorByType} />}
              <span>{t.name}</span>
            </button>
          ))}
          <p className="tray-tip muted small">Tap to add, or drag onto the field.</p>
        </aside>

        <main className="field-area">
          <FieldCanvas
            ref={fieldRef}
            layout={layout}
            library={library}
            settings={settings}
            selected={selected}
            mode={mode}
            onSelect={setSelected}
            onBunkerChange={onBunkerChange}
            onZoneMove={onZoneMove}
            onZoneDrawn={(points) => setPrompt({ kind: 'zoneName', points })}
            onDoubleTapEmpty={(x, y) => setView3d({ x, y })}
          />

          {selBunker && selType && (
            <div className="inspector">
              <div className="row gap-s wrap">
                <BunkerIcon t={selType} o={selBunker.orientation} size={36} byType={settings.colorByType} />
                <input
                  className="text-input slim"
                  placeholder={`Name it (e.g. Viper) · ${selType.name}`}
                  value={selBunker.name ?? ''}
                  onChange={(e) => {
                    const name = e.target.value;
                    put({ ...layout, bunkers: layout.bunkers.map((b) => (b.id === selBunker.id ? { ...b, name } : b)), updatedAt: Date.now() });
                  }}
                />
                {selType.orientations.length > 1 &&
                  selType.orientations.map((o) => (
                    <button key={o} className={'btn seg' + (selBunker.orientation === o ? ' on' : '')} onClick={() => onBunkerChange(selBunker.id, { orientation: o }, true)}>
                      {ORIENTATION_LABEL[o]}
                    </button>
                  ))}
              </div>
              <div className="row gap-s wrap">
                <button className="btn" onClick={() => onBunkerChange(selBunker.id, { rot: normRot(selBunker.rot - 15) }, true)}>⟲ 15°</button>
                <span className="rot-readout">{Math.round(selBunker.rot)}°</span>
                <button className="btn" onClick={() => onBunkerChange(selBunker.id, { rot: normRot(selBunker.rot + 15) }, true)}>⟳ 15°</button>
                <button className="btn" onClick={() => onBunkerChange(selBunker.id, { rot: normRot(selBunker.rot + 90) }, true)}>90°</button>
                <span className="spacer" />
                <button
                  className="btn"
                  onClick={() => {
                    const r = duplicateBunker(layout, selBunker.id, settings, selType);
                    commit(() => r.layout);
                    if (r.newId) setSelected({ kind: 'bunker', id: r.newId });
                  }}
                >
                  Duplicate
                </button>
                <button
                  className="btn danger"
                  onClick={() => {
                    commit((l) => removeBunker(l, selBunker.id, settings.mirror));
                    setSelected(null);
                  }}
                >
                  Delete{settings.mirror && selBunker.twinId ? ' both' : ''}
                </button>
              </div>
              <div className="row gap-s wrap">
                <span className="air-label">Air</span>
                <span className="small muted">Soft</span>
                <input
                  className="air-range"
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={selBunker.air ?? layout.air ?? 0}
                  onChange={(e) => onBunkerChange(selBunker.id, { air: parseFloat(e.target.value) }, false)}
                  onPointerUp={(e) => onBunkerChange(selBunker.id, { air: parseFloat((e.target as HTMLInputElement).value) }, true)}
                  aria-label="Air in this bunker"
                />
                <span className="small muted">Full</span>
                <button className="btn" disabled={selBunker.air === undefined} onClick={() => onBunkerChange(selBunker.id, { air: undefined }, true)}>
                  Reset to normal
                </button>
              </div>
              <p className="muted small">
                {displayName(selBunker, selType)} · drag to move · twist two fingers or use the round handle to turn
                {settings.mirror && selBunker.twinId ? ' · its mirror twin is outlined in yellow' : ''}
              </p>
            </div>
          )}

          {selZone && (
            <div className="inspector">
              <div className="row gap-s wrap">
                <strong className="zone-name">{selZone.name}</strong>
                <button className="btn" onClick={() => setPrompt({ kind: 'renameZone', id: selZone.id })}>Rename</button>
                {ZONE_COLORS.map((c) => (
                  <button
                    key={c}
                    className={'swatch' + (selZone.color === c ? ' on' : '')}
                    style={{ background: c }}
                    aria-label="Zone color"
                    onClick={() => commit((l) => ({ ...l, zones: l.zones.map((z) => (z.id === selZone.id ? { ...z, color: c } : z)) }))}
                  />
                ))}
                <span className="spacer" />
                <button
                  className="btn danger"
                  onClick={() => {
                    commit((l) => ({ ...l, zones: l.zones.filter((z) => z.id !== selZone.id) }));
                    setSelected(null);
                  }}
                >
                  Delete zone
                </button>
              </div>
              <p className="muted small">Drag the zone to move it.</p>
            </div>
          )}
        </main>
      </div>

      {ghost && ghostType && (
        <div className="ghost" style={{ left: ghost.x, top: ghost.y }}>
          <BunkerIcon t={ghostType} size={Math.max(36, ghostPx * 1.15)} />
        </div>
      )}

      {prompt?.kind === 'rename' && (
        <TextPrompt
          title="Rename layout"
          initial={layout.name}
          okLabel="Rename"
          onOk={(v) => {
            if (v.trim()) setLayout({ ...layout, name: v.trim(), updatedAt: Date.now() });
            setPrompt(null);
          }}
          onClose={() => setPrompt(null)}
        />
      )}
      {prompt?.kind === 'zoneName' && (
        <TextPrompt
          title="Name this zone"
          placeholder="e.g. Gateway"
          okLabel="Add zone"
          onOk={(v) => {
            const z: Zone = { id: newId(), name: v.trim() || 'Zone', points: prompt.points, color: ZONE_COLORS[layout.zones.length % ZONE_COLORS.length] };
            commit((l) => ({ ...l, zones: [...l.zones, z] }));
            setPrompt(null);
          }}
          onClose={() => setPrompt(null)}
        />
      )}
      {prompt?.kind === 'renameZone' && (
        <TextPrompt
          title="Rename zone"
          initial={layout.zones.find((z) => z.id === prompt.id)?.name}
          okLabel="Rename"
          onOk={(v) => {
            commit((l) => ({ ...l, zones: l.zones.map((z) => (z.id === prompt.id ? { ...z, name: v.trim() || z.name } : z)) }));
            setPrompt(null);
          }}
          onClose={() => setPrompt(null)}
        />
      )}

      {menu === 'more' && (
        <Sheet title="More" onClose={() => setMenu(null)}>
          <div className="menu-list">
            <button className="btn" onClick={() => void copyCode()}>Copy layout code</button>
            <button
              className="btn"
              onClick={async () => {
                setMenu(null);
                const r = await shareLayoutFile(layout);
                flash(r === 'shared' ? 'Shared' : 'File saved');
              }}
            >
              Share as file
            </button>
            <button className="btn" onClick={() => { fieldRef.current?.fit(); setMenu(null); }}>Fit field to screen</button>
            <label className="menu-row">
              <span>Snap magnet pulls to</span>
              <select value={settings.snapStep} onChange={(e) => onSettings({ snapStep: parseFloat(e.target.value) })}>
                <option value={10}>Grid lines (every 10 ft)</option>
                <option value={5}>Grid lines and halfway (every 5 ft)</option>
                <option value={2.5}>Every 2.5 ft</option>
                <option value={1}>Every foot</option>
              </select>
            </label>
            <div className="menu-row">
              <span>Air in all bunkers</span>
              <input
                className="air-range"
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={layout.air ?? 0}
                onChange={(e) => put({ ...layout, air: parseFloat(e.target.value), updatedAt: Date.now() })}
                aria-label="Air in all bunkers"
              />
              <button className="btn" onClick={() => commit((l) => ({ ...l, air: 0, bunkers: l.bunkers.map((b) => ({ ...b, air: undefined })) }))}>
                Reset all to normal
              </button>
            </div>
            <label className="menu-row">
              <span>Color each bunker type differently (2D)</span>
              <input type="checkbox" checked={settings.colorByType} onChange={(e) => onSettings({ colorByType: e.target.checked })} />
            </label>
            <label className="menu-row">
              <span>Show bunker codes</span>
              <input type="checkbox" checked={settings.showCodes} onChange={(e) => onSettings({ showCodes: e.target.checked })} />
            </label>
            <p className="muted small">
              Last saved: {layout.savedAt ? new Date(layout.savedAt).toLocaleString() : 'not yet'}. Changes also save on their own as you work.
            </p>
          </div>
        </Sheet>
      )}

      {view3d && (
        <Suspense fallback={<div className="overlay-loading">Loading 3D…</div>}>
          <View3D
            layout={layout}
            library={library}
            start={view3d}
            settings={settings}
            onSettings={onSettings}
            onClose={() => setView3d(null)}
            onAirChange={(v) => {
              const l = layoutRef.current;
              if (l && (l.air ?? 0) !== v) put({ ...l, air: v, updatedAt: Date.now() });
            }}
          />
        </Suspense>
      )}

      <Toast text={toast} />
    </div>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button className={'btn toggle' + (on ? ' on' : '')} onClick={onClick} aria-pressed={on}>
      <span className="dot" />
      {label}
    </button>
  );
}
