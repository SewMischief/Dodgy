// Old names that may still be saved on an iPad, and what they are called now (Dec 11 renames).
// Everything that reads saved data passes it through here, so nobody loses a setting or a note.

/** Theme ids: Woodsy is now Lodge (same look). Standard, Linen (was Cozy), and Blaze (was Candy and Desert) were
 * retired on Dec 20 (Goldy), and Clear too: the warm and light ones open as Lodge day, and Blaze's orange and black opens as DBS tribute.
 * Sun max joined DBS tribute on Dec 22 (Goldy). */
export const OLD_THEME: Record<string, string> = {
  woodsy: 'lodge', cozy: 'lodgeday', linen: 'lodgeday', standard: 'lodgeday', beach: 'lodgeday', chill: 'lodgeday',
  blaze: 'dbs', candy: 'dbs', desert: 'dbs', clear: 'lodgeday', sunmax: 'dbs',
};
export const themeId = (id: string | undefined): string | undefined => (id && OLD_THEME[id]) || id;

/** Guide pages and sections: Study is now Review. */
export const guideId = (id: string): string => (id === 'study' ? 'review' : id.startsWith('study-') ? 'review-' + id.slice(6) : id);

/**
 * A saved screen (the app's last page), upgraded to today's names: the field walk's Study is now Review, and the stats
 * page inside Track (its `start`, or where one of its pages goes back to) is now called stats. It was review, which is
 * the name of a page of its own now.
 */
export function upgradeScreen<T>(json: string): T {
  return JSON.parse(json, (k, v) => {
    if ((k === 'start' || k === 'back') && v?.name === 'review') return { ...v, name: 'stats' };
    if ((k === 'mode' || k === 'from') && v === 'study') return 'review';
    if (v && typeof v === 'object' && !Array.isArray(v) && 'study' in v) {
      const { study, ...rest } = v as Record<string, unknown>;
      return { ...rest, review: study };
    }
    return v;
  }) as T;
}
