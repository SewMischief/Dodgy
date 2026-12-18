import { listEvents, loadEvent } from '../events/store';
import { CURRENT_EVENT, leadEvent } from '../events/pick';

/** The tournament of the event Home leads with, so Scout and the Archive agree on what is "now". */
export async function leadTourId(): Promise<string | undefined> {
  const lead = leadEvent(await listEvents(), localStorage.getItem(CURRENT_EVENT));
  return lead ? (await loadEvent(lead.id))?.tournamentId : undefined;
}
