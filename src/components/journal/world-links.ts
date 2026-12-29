/** The ways to pages about a game. Pages call these, so an address is written down once. */

import { router } from 'expo-router';

import { writeSpot, type Spot } from '@/domain/maps/map';

import type { TabId } from '@/domain/games/tabs';

/** Where the player is going, and what they did since. */
export const updateGoing = (id: string) => router.push({ pathname: '/game/[id]/going', params: { id } });

/** A game's page with one of its tabs open. The player's own go by their id. */
export const openTab = (id: string, tab: TabId | (string & {})) =>
  router.push({ pathname: '/game/[id]', params: { id, tab } });

export const openPlaces = (id: string) => openTab(id, 'place');

export const openPeople = (id: string) => openTab(id, 'person');

export const openPlace = (id: string, place: string) =>
  router.push({ pathname: '/game/[id]/place/[place]', params: { id, place } });

/** A map, around one of its pins when that is given. */
export const openMap = (id: string, map: string, pin?: string) =>
  router.push({ pathname: '/game/[id]/map', params: { id, map, pin } });

/** A map around a spot, such as a door. */
export const openMapNear = (id: string, map: string, spot: Spot) =>
  router.push({ pathname: '/game/[id]/map', params: { id, map, near: writeSpot(spot) } });

/** Writes on a map, or what the `door` there needs. */
export const writeOnMap = (id: string, map: string, spot: Spot, door = false) =>
  router.push({
    pathname: '/game/[id]/map-text',
    params: { id, map, at: writeSpot(spot), door: door ? '1' : undefined },
  });

/** A map with the pen in hand. */
export const drawMap = (id: string, map: string) =>
  router.push({ pathname: '/game/[id]/map', params: { id, map, draw: '1' } });

/** A map that asks where the player is, then goes back. */
export const markOnMap = (id: string, map: string) =>
  router.push({ pathname: '/game/[id]/map', params: { id, map, here: '1' } });

/** A drawing to go on with, or a new one: for a note, or about someone, somewhere or one of the player's tabs. */
export type DrawParams = {
  id: string;
  sketch?: string;
  entry?: string;
  person?: string;
  place?: string;
  tab?: string;
};
export const openDrawing = (params: DrawParams) => router.push({ pathname: '/game/[id]/draw', params });

/** A map picture turned into rooms and hallways. */
export const convertMap = (id: string, map: string) =>
  router.push({ pathname: '/game/[id]/map-convert', params: { id, map } });

/** Edits `map`, or makes a new one, from `picture` when that is in the journal already. */
export const writeMap = (id: string, params: { map?: string; picture?: string } = {}) =>
  router.push({ pathname: '/game/[id]/map-form', params: { id, ...params } });

export const openPerson = (id: string, person: string) =>
  router.push({ pathname: '/game/[id]/person/[person]', params: { id, person } });

/** The board of who is what to whom. */
export const openBoard = (id: string) => router.push({ pathname: '/game/[id]/board', params: { id } });

/** The same as a list. */
export const openConnections = (id: string) =>
  router.push({ pathname: '/game/[id]/connections', params: { id } });

/**
 * Edits `connection`, or makes a new one, between `from` and `to` when those are known.
 * The board has an Undo of its own, so coming from there no other one is offered.
 */
export const writeConnection = (
  id: string,
  params: { connection?: string; from?: string; to?: string; board?: 'yes' } = {},
) => router.push({ pathname: '/game/[id]/connection', params: { id, ...params } });

/** Edits `place`, or makes a new one inside `parent`. */
export const writePlace = (id: string, params: { place?: string; parent?: string } = {}) =>
  router.push({ pathname: '/game/[id]/place-form', params: { id, ...params } });

/** Edits `person`, or adds someone new. */
export const writePerson = (id: string, person?: string) =>
  router.push({ pathname: '/game/[id]/person-form', params: { id, person } });

/** The playthroughs of a game. */
export const openRuns = (id: string) => router.push({ pathname: '/game/[id]/runs', params: { id } });

/** Edits `run`, or starts another playthrough. */
export const writeRun = (id: string, run?: string) =>
  router.push({ pathname: '/game/[id]/run-form', params: { id, run } });

/** Everything that happened in a game, day by day. */
export const openTimeline = (id: string) => router.push({ pathname: '/game/[id]/timeline', params: { id } });

/** Edits an event on a timeline, or writes one down. `story` starts it as one of the game's own story. */
export const writeEvent = (id: string, params: { event?: string; story?: 'yes' } = {}) =>
  router.push({ pathname: '/game/[id]/event-form', params: { id, ...params } });

/** A picture of how far a game is, to send to a friend. */
export const sendToFriend = (id: string) => router.push({ pathname: '/game/[id]/share', params: { id } });

/** What to read. One of these besides `id`, which is the game. */
export type ReadParams = {
  id: string;
  entry?: string;
  session?: string;
  thought?: string;
  achievement?: string;
  event?: string;
  connection?: string;
  /** The review, the page of notes or the script of the game itself. */
  about?: 'review' | 'notepad' | 'script';
  /** Reads it aloud at once. */
  play?: 'yes';
  /** Set when it was opened from the board, which has an Undo of its own. */
  board?: 'yes';
};

/** Anything the player wrote, to read or to hear. Its Edit button opens the form. */
export const openRead = (params: ReadParams) => router.push({ pathname: '/game/[id]/read', params });

/** A note that has no game yet, to read or to hear. */
export const openUnfiled = (note: string, play?: 'yes') =>
  router.push({ pathname: '/unfiled', params: { note, play } });

/** Progress, stars and the review of a game. */
export const openRating = (id: string) => router.push({ pathname: '/game/[id]/rating', params: { id } });

/** Edits what the player thought of a game on one day, or writes it down. */
export const writeThought = (id: string, thought?: string) =>
  router.push({ pathname: '/game/[id]/thoughts', params: { id, thought } });

/** One part of a script, in Notepad mode. */
export const openPart = (id: string, part: string) =>
  router.push({ pathname: '/notepad', params: { game: id, tab: 'script', page: `script/${part}` } });

/** Another script for the same game. */
export const startScript = (id: string) => router.push({ pathname: '/game/[id]/script-new', params: { id } });

/** Gives a script another name. */
export const nameScript = (id: string, script: string) =>
  router.push({ pathname: '/game/[id]/script-part', params: { id, script } });

/** Gives `part` another name, or adds one to the script. */
export const namePart = (id: string, part?: string) =>
  router.push({ pathname: '/game/[id]/script-part', params: { id, part } });

/** Picks things from the journal for `part`, or to save for later. */
export const addToScript = (id: string, part?: string) =>
  router.push({ pathname: '/game/[id]/script-add', params: { id, part } });

export const shareScript = (id: string) =>
  router.push({ pathname: '/game/[id]/script-share', params: { id } });

/** The months a game was played in. Without a year it opens on the last one it was played in. */
export const openMonths = (id: string, year?: number) =>
  router.push({ pathname: '/game/[id]/months', params: { id, year } });

/** Back, or up to the page this one belongs under when it was opened directly. */
export const backTo = (up: () => void) => (router.canGoBack() ? router.back() : up());

/** How the page of a game is set up. */
export const openLayout = (id: string) => router.push({ pathname: '/game/[id]/layout', params: { id } });
