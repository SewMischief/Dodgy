import { useState } from 'react';
import { WALK_ICON } from './WalkColumn';
import { MAX_OPPS } from '../lib/oppStore';
import { OPP_COLORS, OPP_WIDTHS, type Opp, type OppPose } from '../lib/sight';
import { Ic } from '../lib/lineIcons';

/** The beam in the air, from off to clearer (Goldy wanted it "super transparent"). */
const BEAMS: Array<[number, string]> = [
  [0, 'No beam'],
  [0.07, 'Faint beam'],
  [0.15, 'Clear beam'],
];

/** How what they see looks on the field. Fog: black where they could see you. Lit: bright where they couldn't. */
export type OppLook = 'colors' | 'simple' | 'fog' | 'lit';
const LOOKS: Array<[OppLook, string]> = [
  ['colors', 'Colors'],
  ['simple', 'Simple'],
  ['fog', 'Fog'],
  ['lit', 'Lit'],
];

const POSES: Array<[OppPose, string]> = [
  ['standing', 'Stand'],
  ['kneeling', 'Kneel'],
  ['prone', 'Prone'],
];

/**
 * Opp controls ("opponent paintball player", Goldy's list item A2). Not a menu of its own (Goldy): it opens
 * inside the walk's Options card under the Opps tile. Stand where a player would be, look their way, and drop
 * an opp there; each one's light shows what they see. Turn it, move it, change how low or how wide they see,
 * and pick their color.
 */
export default function OppPanel({
  list,
  look,
  beam,
  onBeam,
  onAdd,
  onChange,
  onMoveHere,
  onRemove,
  onLook,
}: {
  list: Opp[];
  look: OppLook;
  /** The see-through beam in the air: 0 off, else its strength. */
  beam: number;
  onBeam: (v: number) => void;
  onAdd: () => void;
  onChange: (id: string, patch: Partial<Opp>) => void;
  onMoveHere: (id: string) => void;
  onRemove: (id: string) => void;
  onLook: (v: OppLook) => void;
}) {
  const [picking, setPicking] = useState<string | null>(null);
  return (
    <div className="opp-panel">
      {list.length === 0 && <div className="opp-note">Stand where they'd be and look their way, then add an opp.</div>}
      {list.map((w, i) => (
        <div key={w.id} className="opp-row">
          <div className="opp-line">
            <button className="opp-dot" style={{ background: w.color }} onClick={() => setPicking(picking === w.id ? null : w.id)} aria-label={`Opp ${i + 1} color`}>
              {i + 1}
            </button>
            <button className={'pc-ib' + (w.on ? ' on' : '')} onClick={() => onChange(w.id, { on: !w.on })} aria-pressed={w.on} aria-label={w.on ? 'Light on' : 'Light off'}>
              {WALK_ICON.opp}
            </button>
            <button className="pc-ib" onClick={() => onChange(w.id, { dir: w.dir - 15 })} aria-label="Turn left 15°">⟲</button>
            <button className="pc-ib" onClick={() => onChange(w.id, { dir: w.dir + 15 })} aria-label="Turn right 15°">⟳</button>
            <button className="opp-small" onClick={() => onMoveHere(w.id)}>Move here</button>
            <button className="pc-ib" onClick={() => onRemove(w.id)} aria-label="Remove opp"><Ic n="cross" /></button>
          </div>
          {picking === w.id && (
            <div className="opp-line opp-colors">
              {OPP_COLORS.map((c) => (
                <button
                  key={c}
                  className={'opp-swatch' + (c === w.color ? ' on' : '')}
                  style={{ background: c }}
                  aria-label={'Color ' + c}
                  onClick={() => {
                    onChange(w.id, { color: c });
                    setPicking(null);
                  }}
                />
              ))}
            </div>
          )}
          <div className="opp-line">
            <span className="pc-seg">
              {POSES.map(([p, label]) => (
                <button key={p} className={'pc-s' + (w.pose === p ? ' on' : '')} onClick={() => onChange(w.id, { pose: p })}>{label}</button>
              ))}
            </span>
            <span className="pc-seg">
              {OPP_WIDTHS.map((d) => (
                <button key={d} className={'pc-s' + (w.width === d ? ' on' : '')} onClick={() => onChange(w.id, { width: d })}>{d}°</button>
              ))}
            </span>
          </div>
        </div>
      ))}
      <div className="opp-line">
        <button className="pc-go opp-add" disabled={list.length >= MAX_OPPS} onClick={onAdd}>+ Opp here ({list.length} of {MAX_OPPS})</button>
      </div>
      <span className="pc-seg pc-wide" aria-label="Look on the field">
        {LOOKS.map(([v, label]) => (
          <button key={v} className={'pc-s' + (look === v ? ' on' : '')} aria-pressed={look === v} onClick={() => onLook(v)}>{label}</button>
        ))}
      </span>
      <span className="pc-seg pc-wide" aria-label="Beam in the air">
        {BEAMS.map(([v, label]) => (
          <button key={label} className={'pc-s' + (beam === v ? ' on' : '')} onClick={() => onBeam(v)}>{label}</button>
        ))}
      </span>
    </div>
  );
}
