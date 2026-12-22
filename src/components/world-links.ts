import { router } from 'expo-router';

export const openPlaces = (id: string) => router.push({ pathname: '/game/[id]/places', params: { id } });

export const openPeople = (id: string) => router.push({ pathname: '/game/[id]/people', params: { id } });

export const openPlace = (id: string, place: string) =>
  router.push({ pathname: '/game/[id]/place/[place]', params: { id, place } });

export const openPerson = (id: string, person: string) =>
  router.push({ pathname: '/game/[id]/person/[person]', params: { id, person } });

/** Edits `place`, or makes a new one inside `parent`. */
export const writePlace = (id: string, params: { place?: string; parent?: string } = {}) =>
  router.push({ pathname: '/game/[id]/place-form', params: { id, ...params } });

/** Edits `person`, or adds someone new. */
export const writePerson = (id: string, person?: string) =>
  router.push({ pathname: '/game/[id]/person-form', params: { id, person } });

/** Back, or up to the page this one belongs under when it was opened directly. */
export const backTo = (up: () => void) => (router.canGoBack() ? router.back() : up());
