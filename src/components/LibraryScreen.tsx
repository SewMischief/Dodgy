import { useState } from 'react';
import PageHead, { PageUp } from './PageHead';
import { useDodgyItems } from './DodgyMenu';
import { LINE_ICON } from '../lib/lineIcons';
import type { BunkerType } from '../lib/types';
import { DEFAULT_LIBRARY, orientationLabel } from '../lib/library';
import BunkerIcon from './BunkerIcon';
import { Confirm } from './Sheet';

type NumKey = 'length' | 'width' | 'height';

const LABELS: Record<string, [string, string]> = {
  cylinder: ['Across', ''],
  triangle: ['Side', ''],
  plus: ['Overall', 'Arm width'],
  pyramid: ['Base', ''],
};

export default function LibraryScreen({ library, onChange, back, onBack }: { library: BunkerType[]; onChange: (l: BunkerType[]) => void; /** Where Back goes. */ back: string; onBack: () => void }) {
  const [resetting, setResetting] = useState(false);

  const setNum = (id: string, key: NumKey, raw: string) => {
    const v = parseFloat(raw);
    if (!isFinite(v) || v <= 0 || v > 60) return;
    onChange(
      library.map((t) => {
        if (t.id !== id) return t;
        const next: BunkerType = { ...t, [key]: v, edited: true, guesses: t.guesses.filter((g) => g !== key) };
        // Bunkers with a real 3D shape keep their shape: the other sizes grow or shrink with this one.
        if (t.model) {
          const k = v / t[key];
          return { ...next, length: round1(t.length * k), width: round1(t.width * k), height: round1(t.height * k), belly: t.belly && { length: (t.belly.length ?? 0) * k, width: (t.belly.width ?? 0) * k }, [key]: v };
        }
        // Round bunkers and triangles have one size; keep both numbers in step.
        if ((t.shape === 'cylinder' || t.shape === 'pyramid') && key === 'length') next.width = v;
        // Doritos are equal-sided triangles.
        if (t.shape === 'triangle' && key === 'length') next.width = (v * Math.sqrt(3)) / 2;
        return next;
      }),
    );
  };

  const setName = (id: string, name: string) => onChange(library.map((t) => (t.id === id ? { ...t, name } : t)));

  useDodgyItems([{ key: 'reset', label: 'Reset sizes', icon: LINE_ICON.reset, onClick: () => setResetting(true), page: true }]);

  return (
    <div className="library">
      <PageHead page="library" title="Bunker library" sub={<PageUp to={back} onClick={onBack} />} />
      <p className="muted pad">
        Sizes are in feet. Changing a size here updates every layout that uses that bunker. <span className="guess">est.</span> marks a number estimated
        from photos; it goes away once you type your own.
      </p>
      <div className="lib-grid">
        {library.map((t) => {
          const [l1, l2] = (t.model && t.shape !== 'cylinder' ? undefined : LABELS[t.shape]) ?? ['Length', 'Width'];
          const single = t.shape === 'cylinder' || (!t.model && (t.shape === 'pyramid' || t.shape === 'triangle'));
          return (
            <div key={t.id} className="lib-card">
              <div className="lib-icon"><BunkerIcon t={t} size={56} /></div>
              <div className="lib-body">
                <input className="name-input" value={t.name} onChange={(e) => setName(t.id, e.target.value)} />
                <div className="muted small">
                  {t.standard} · {t.code} · {t.orientations.map((o) => orientationLabel(t, o)).join(', ')}
                </div>
                <div className="dims">
                  <Num label={l1} value={t.length} guess={t.guesses.includes('length')} onChange={(v) => setNum(t.id, 'length', v)} />
                  {!single && <Num label={l2 || 'Width'} value={t.width} guess={t.guesses.includes('width')} onChange={(v) => setNum(t.id, 'width', v)} />}
                  <Num label="Height" value={t.height} guess={t.guesses.includes('height')} onChange={(v) => setNum(t.id, 'height', v)} />
                </div>
                {(t.note || t.guesses.includes('shape')) && (
                  <div className="muted small">
                    {t.note}
                    {t.guesses.includes('shape') && <> {t.note ? '· ' : ''}Shape is a guess from photos.</>}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {resetting && (
        <Confirm
          title="Reset all sizes?"
          message="Every bunker goes back to the starting names and sizes."
          okLabel="Reset"
          danger
          onOk={() => {
            onChange(DEFAULT_LIBRARY.map((t) => ({ ...t })));
            setResetting(false);
          }}
          onClose={() => setResetting(false)}
        />
      )}
    </div>
  );
}

function Num({ label, value, guess, onChange }: { label: string; value: number; guess: boolean; onChange: (v: string) => void }) {
  const [text, setText] = useState(String(+value.toFixed(2)));
  return (
    <label className="num">
      <span>
        {label} {guess && <span className="guess">est.</span>}
      </span>
      <input
        inputMode="decimal"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => onChange(text)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </label>
  );
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}
