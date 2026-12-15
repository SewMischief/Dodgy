// A heat map drawn on a layout: Stats, and a player's Scouting tab (Plan B step 6a).
import type Konva from 'konva';
import type { BunkerType, Layout } from '../lib/types';
import FieldView, { useFit } from './FieldView';
import { HeatDots, HeatLayer } from './Heat';
import type { HeatPt } from './stats';

export default function HeatField({ stageRef, pts, layout, library, dots, small }: { stageRef?: React.RefObject<Konva.Stage | null>; pts: HeatPt[]; layout?: Layout; library: BunkerType[]; dots?: boolean; small?: boolean }) {
  const [ref, fit] = useFit();
  return (
    <div className={'heat-field' + (small ? ' small' : '')} ref={ref}>
      <FieldView ref={stageRef} fit={fit} layout={layout} library={library} under={<HeatLayer pts={pts} />}>
        {dots && <HeatDots pts={pts} />}
      </FieldView>
    </div>
  );
}
