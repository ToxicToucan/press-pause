/** The drawings of stamps and doors. */

import type { DoorState, StampIcon } from '@/domain/maps/stamps';

/** On the same 11 by 10 grid as the icons of the tabs. */
export const stampPaths: Record<StampIcon, string> = {
  door: 'M2 0h7v10h-7zM7 5h1v1h-1z',
  stairs: 'M9 0h2v10h-11v-3h3v-2h3v-3h3z',
  key: 'M1 2h4v1h1v1h5v2h-1v2h-2v-2h-2v1h-1v1h-4v-1h-1v-4h1zM2 4v2h2v-2z',
  item: 'M5 0h1v1h1v2h1v1h2v1h1v1h-1v1h-2v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-2v-1h-1v-1h1v-1h2v-1h1v-2h1z',
  chest: 'M1 1h9v3h-9zM0 5h4v2h3v-2h4v4h-11zM5 5h1v1h-1z',
  save: 'M0 0h9v1h1v1h1v8h-11zM3 1v3h5v-3zM2 6v3h7v-3z',
  arrow: 'M1 4h5v-3h1v1h1v1h1v1h1v2h-1v1h-1v1h-1v1h-1v-3h-5z',
};

/** Each state has its own shape as well, so nobody has to tell the colors apart. The colors are the same in every theme. */
export const doorLooks: Record<DoorState, { path: string; fill?: string }> = {
  closed: { path: stampPaths.door },
  open: { path: 'M2 0h7v10h-1v-9h-2v9h-4z', fill: '#5fc27e' },
  locked: { path: 'M3 0h5v1h1v3h1v6h-9v-6h1v-3h1zM4 1v3h3v-3zM5 6v2h1v-2z', fill: '#f2b93b' },
  blocked: {
    path: 'M1 1h2v1h1v1h1v1h1v-1h1v-1h1v-1h2v2h-1v1h-1v1h-1v1h1v1h1v1h1v2h-2v-1h-1v-1h-1v-1h-1v1h-1v1h-1v1h-2v-2h1v-1h1v-1h1v-1h-1v-1h-1v-1h-1z',
    fill: '#ee6a5f',
  },
};
/** Dark enough on all of them. */
export const doorInk = '#15151a';
