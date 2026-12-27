/**
 * A teammate's plan is kept on this device as a layout of its own (src/plans), never mixed into yours. It opens from Team
 * plans, so the lists of your own layouts leave it out.
 */
const PREFIX = 'team-';
export const teamCopyId = (plan: string) => PREFIX + plan;
export const isTeamCopy = (id: string) => id.startsWith(PREFIX);
