import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { loadLayout } from '../lib/store';
import type { BunkerType, Layout, Settings } from '../lib/types';
import { isPhone } from '../sandbox/controls';
import { listFields } from '../sandbox/store';
import { COLORS, IN_APP, type FromGame, type PlayField, type PlaySetup, type ToGame } from './setup';

const toField = (l: Layout): PlayField => ({ id: l.id, name: l.name, bunkers: l.bunkers });

/** Your other fields, to pick from the game's menu. Read only. */
async function otherFields(id: string): Promise<PlayField[]> {
  try {
    const { free, inEvents } = await listFields();
    const all = await Promise.all([...free, ...inEvents].filter((f) => f.id !== id).map((f) => loadLayout(f.id)));
    return all.filter((l) => !!l).map(toField);
  } catch {
    return [];
  }
}

/**
 * Play (Goldy, Dec 25): the first-person game, full screen over the field, on the field as it looks right now. The game
 * is a page of its own (play.html, src/play), so it loads only when it's opened, and closing it frees everything it used.
 * It gets copies, and only ever says "ready" and "close", so it can't change a field.
 */
export default function PlayGame({ layout, library, settings, onClose }: { layout: Layout; library: BunkerType[]; settings: Settings; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const now = useRef({ layout, library, settings, onClose });
  now.current = { layout, library, settings, onClose };

  useEffect(() => {
    const others = otherFields(now.current.layout.id);
    const hear = (e: MessageEvent<FromGame>) => {
      const game = frame.current?.contentWindow;
      if (!game || e.source !== game || e.origin !== location.origin) return;
      if (e.data?.play === 'close') now.current.onClose();
      if (e.data?.play !== 'ready') return;
      void others.then((more) => {
        const { layout: l, library: kit, settings: s } = now.current;
        const css = getComputedStyle(document.documentElement);
        const setup: PlaySetup = {
          fields: [toField(l), ...more],
          library: kit,
          phone: isPhone(),
          look: s.viewStyle,
          body: s.bodyColor,
          cap: s.capColor,
          mirror: s.mirrorColors,
          colors: Object.fromEntries(COLORS.map((c) => [c, css.getPropertyValue(c).trim()])),
        };
        frame.current?.contentWindow?.postMessage({ play: 'setup', setup } satisfies ToGame, location.origin);
        frame.current?.focus();
      });
    };
    addEventListener('message', hear);
    return () => removeEventListener('message', hear);
  }, []);

  return createPortal(
    <div className="play-game">
      <iframe ref={frame} src={'./play.html' + IN_APP} title="Play" allow="accelerometer; gyroscope; autoplay" />
    </div>,
    document.body,
  );
}
