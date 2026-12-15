// Fields' event groups: each event's fields with the event they belong to (pure, so it can be tested).
import type { LayoutSummary } from '../lib/store';
import type { DodgyEvent } from '../events/types';

/** A field that belongs to an event, with the event it belongs to. */
export type EventField = LayoutSummary & { eventId: string; eventName: string; status: DodgyEvent['status'] };

/** The pure part, for tests: each event's fields in its own order; events that start later come first. */
export function eventFieldsOf(all: LayoutSummary[], events: DodgyEvent[]): EventField[] {
  const byId = new Map(all.map((l) => [l.id, l]));
  const newest = [...events].sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''));
  return newest.flatMap((e) =>
    e.layoutIds.map((id) => byId.get(id)).filter((l): l is LayoutSummary => !!l).map((l) => ({ ...l, eventId: e.id, eventName: e.name, status: e.status })),
  );
}
