/** The names of the main tabs, by route. The page behind each one uses the same name. */
export const mainTabs = { index: 'Home', inbox: 'Quick add', more: 'Options' } as const;

/** Where the pages with the main tabs under them are. */
export const mainPages = ['/', '/inbox', '/more'];
