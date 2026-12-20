/** A bunker being dragged from the Bunkers tray onto the field. */
export interface TrayDrag {
  typeId: string;
  sx: number;
  sy: number;
  active: boolean;
  id: number;
}

/**
 * Whether a cancelled touch ends this drag. Always, once it's the same finger: iPad cancels a touch when the tray
 * scrolls or the system takes it, and a drag kept alive then left its bunker picture stuck on screen
 * (Goldy's iPad screenshot, Dec 20: a Dorito over the Mini wall tile).
 */
export const endsOnCancel = (d: TrayDrag | null, pointerId: number) => !!d && d.id === pointerId;
