import { useEffect, useRef, useState } from 'react';
import { NXL_2026, addNxlPic, deletePic, listPics, mapUrl, picUrl, type FieldPic, type FieldMap, type MapStyle } from '../lib/fieldMaps';

/** Pictures kept on this iPad, with their thumbnails. */
export function usePics(): [FieldPic[], () => void] {
  const [pics, setPics] = useState<FieldPic[]>([]);
  const refresh = () => void listPics().then(setPics);
  useEffect(refresh, []);
  return [pics, refresh];
}
function useUrls(pics: FieldPic[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const ids = pics.map((p) => p.id).join(',');
  useEffect(() => {
    let alive = true;
    void Promise.all(pics.map(async (p) => [p.id, (await picUrl(p)) ?? ''] as const)).then((e) => alive && setUrls(Object.fromEntries(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);
  return urls;
}

/** NXL layouts: the built-in 2026 season plus any added in the Library. */
export function NxlLayouts({ onPickBuiltIn, onPickPic, library }: { onPickBuiltIn?: (m: FieldMap, style: MapStyle) => void; onPickPic?: (p: FieldPic) => void; library?: boolean }) {
  const [style, setStyle] = useState<MapStyle>('grid');
  const [pics, refresh] = usePics();
  const mine = pics.filter((p) => p.kind === 'nxl');
  const urls = useUrls(mine);
  const file = useRef<HTMLInputElement>(null);
  const [naming, setNaming] = useState<File | null>(null);
  const [name, setName] = useState('');
  return (
    <div className="pics">
      <div className="seg-row" role="tablist">
        <button className={'btn seg' + (style === 'grid' ? ' on' : '')} onClick={() => setStyle('grid')}>With grid</button>
        <button className={'btn seg' + (style === 'clean' ? ' on' : '')} onClick={() => setStyle('clean')}>Clean</button>
        {library && <button className="btn" onClick={() => file.current?.click()}>+ Add NXL layout</button>}
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setNaming(f); setName(''); } }} />
      </div>
      {naming && (
        <div className="row gap pics-name">
          <input className="text-input" autoFocus placeholder="Event name, e.g. Las Vegas Open 2027" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn primary" disabled={!name.trim()} onClick={() => void addNxlPic(name.trim(), naming).then(() => { setNaming(null); refresh(); })}>Add</button>
          <button className="btn" onClick={() => setNaming(null)}>Cancel</button>
        </div>
      )}
      <div className="map-pick">
        {mine.map((p) => (
          <Card key={p.id} img={urls[p.id]} title={p.name} sub="Added on this device" onPick={onPickPic && (() => onPickPic(p))}
            extra={library ? <button className="btn danger" onClick={() => void deletePic(p.id).then(refresh)}>Delete</button> : undefined} />
        ))}
        {NXL_2026.map((m) => (
          <Card key={m.id} img={mapUrl(m, style)} title={m.name + ' 2026'} sub={`${m.place} · ${m.dates}`} onPick={onPickBuiltIn && (() => onPickBuiltIn(m, style))}
            extra={library ? <a className="btn" href={mapUrl(m, style)} download={`NXL ${m.name} 2026${style === 'clean' ? ' (clean)' : ''}.jpg`}>Save picture</a> : undefined} />
        ))}
      </div>
    </div>
  );
}

/** Saved fields: pictures someone uploaded and lined up, kept by field name. */
export function SavedFields({ onPick, library, match }: { onPick?: (p: FieldPic) => void; library?: boolean; match?: string }) {
  const [pics, refresh] = usePics();
  const key = match?.trim().toLowerCase();
  const mine = pics.filter((p) => p.kind === 'field').sort((a, b) => Number(b.name.trim().toLowerCase() === key) - Number(a.name.trim().toLowerCase() === key));
  const urls = useUrls(mine);
  if (!mine.length) return <p className="muted">No saved fields yet. A photo you upload and set under a layout is kept here under that layout's name.</p>;
  return (
    <div className="map-pick">
      {mine.map((p) => (
        <Card key={p.id} img={urls[p.id]} title={p.name} sub={(p.name.trim().toLowerCase() === key ? 'Same name as this field · ' : '') + new Date(p.savedAt).toLocaleDateString()} onPick={onPick && (() => onPick(p))}
          extra={library ? <button className="btn danger" onClick={() => void deletePic(p.id).then(refresh)}>Delete</button> : undefined} />
      ))}
    </div>
  );
}

function Card({ img, title, sub, onPick, extra }: { img?: string; title: string; sub: string; onPick?: () => void; extra?: React.ReactNode }) {
  const body = (
    <>
      {img ? <img src={img} alt="" loading="lazy" /> : <div className="map-blank" />}
      <b>{title}</b>
      <span className="muted small">{sub}</span>
    </>
  );
  return onPick ? (
    <button className="map-card" onClick={onPick}>{body}</button>
  ) : (
    <div className="map-card">{body}{extra}</div>
  );
}
