// Old names that may still be saved on an iPad, and what they are called now (Dec 11 renames).
// Everything that reads saved data passes it through here, so nobody loses a setting or a note.

/** Theme ids: Cozy is now Linen, and Woodsy is now Lodge (same looks). Candy and Desert became Blaze. */
export const OLD_THEME: Record<string, string> = { cozy: 'linen', woodsy: 'lodge', candy: 'blaze', desert: 'blaze' };
export const themeId = (id: string | undefined): string | undefined => (id && OLD_THEME[id]) || id;

/** Guide pages and sections: Study is now Review. */
export const guideId = (id: string): string => (id === 'study' ? 'review' : id.startsWith('study-') ? 'review-' + id.slice(6) : id);

/**
 * A saved screen (the app's last page, or Track's last page), upgraded to today's names:
 * the field walk's Study is now Review, and the stats page inside Track is now called stats (it was review).
 */
export function upgradeScreen<T>(json: string): T {
  return JSON.parse(json, (k, v) => {
    if (k === 'name' && v === 'review') return 'stats';
    if ((k === 'mode' || k === 'from') && v === 'study') return 'review';
    if (v && typeof v === 'object' && !Array.isArray(v) && 'study' in v) {
      const { study, ...rest } = v as Record<string, unknown>;
      return { ...rest, review: study };
    }
    return v;
  }) as T;
}
