/** The names of the main tabs, by route. The page behind each one uses the same name. */
export const mainTabs = { index: 'Home', inbox: 'Quick add', player: 'Player', more: 'Options' } as const;

/** Where each of them is. */
export const tabPaths = { index: '/', inbox: '/inbox', player: '/player', more: '/more' } as const;

/** The pages with the main tabs under them. */
export const mainPages: string[] = Object.values(tabPaths);
