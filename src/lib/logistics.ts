/**
 * The team's flights, rides, and house live in their own private app (repo team-logistics), which signs people in
 * itself. It must stay a sewmischief.com address: an iPhone blocks sign-in cookies for any other site shown inside a page.
 */
export const LOGISTICS = 'https://logistics.sewmischief.com/';

/** One of its pages, without its own header and buttons: Dodgy's header and menu do that (TeamScreen.tsx). */
export const teamAppUrl = (tab: string, dark: boolean) => `${LOGISTICS}?dodgy=${dark ? 'dark' : 'light'}#${tab}`;
