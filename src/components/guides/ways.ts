/** The ways to the pages of a guide. */

import { router } from 'expo-router';

/** The guide on the whole page. `from` the box, the booklet in its case opened into it. */
export const openGuide = (id: string, link: string, from?: 'box') =>
  router.push({ pathname: '/game/[id]/guide', params: { id, link, from } });

/** The form for a guide, for a new one as a manual or a guide. */
export const writeGuide = (params: { id: string; link?: string; kind?: 'manual' | 'guide' }) =>
  router.push({ pathname: '/game/[id]/link', params });
