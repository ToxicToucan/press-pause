/** Turns everything that has a day into the days of a timeline, and says what counts as a milestone. */

import { inOrder } from '@/domain/basics/order';
import type { Achievement } from '@/domain/journal/achievement';
import type { GameEvent } from '@/domain/journal/event';
import { describeBreak, today } from '@/domain/basics/dates';
import { placeIdsOf, type Entry } from '@/domain/journal/entry';
import { canSolve, findGroups, general, groupOf, type FindGroup } from '@/domain/journal/note-categories';
import { nextOf } from '@/domain/sessions/going';
import type { GameMap } from '@/domain/maps/map';
import { titleOf, toWords } from '@/domain/writing/markdown';
import type { Person } from '@/domain/world/person';
import type { GamePhoto } from '@/domain/pictures/photo';
import type { Place } from '@/domain/world/place';
import { didIn } from '@/domain/sessions/recap';
import { describePlayTime, type Session } from '@/domain/sessions/session';

import type { Game, PlayState } from './game';
import { stateOf } from './kinds';
import type { OwnTab } from './own-tab';
import { runTitle, type Run } from './playthrough';
import { thoughtKinds, type GameThought } from './review';
import type { ChangeMark } from './year';

/** Time with a day that no session holds, or a session that ended without a word or a time. */
export type LooseTime = {
  id: string;
  at: string;
  /** Null when the session wasn't timed. */
  minutes: number | null;
  /** There is a session with words for it, which only doesn't say how long it was. */
  isNoted: boolean;
};

export type TimelineChange = Pick<ChangeMark, 'was' | 'state' | 'at' | 'source'> & {
  /** Beaten put this day in Finished on, so the game was played here. */
  filledDay: string | null;
};

/** What the journal knows about one playthrough, with the hidden parts already taken out. */
type TimelineRecords = {
  game: Game;
  runs: Run[];
  entries: Entry[];
  sessions: Session[];
  people: Person[];
  places: Place[];
  photos: GamePhoto[];
  maps: GameMap[];
  achievements: Achievement[];
  events: GameEvent[];
  thoughts: GameThought[];
  ownTabs: OwnTab[];
  changes: TimelineChange[];
  loose: LooseTime[];
};

export type NoteIcon = FindGroup | 'todo' | 'notes' | 'done' | 'person' | 'place' | 'journal';

/** The page that a tap opens. */
export type TimelineLink =
  | {
      kind: 'entry' | 'session' | 'thought' | 'achievement' | 'event' | 'person' | 'place' | 'map' | 'photo';
      id: string;
    }
  | { kind: 'places' | 'rating' };

type Common = {
  id: string;
  /** An instant, or only a day, which goes after everything with a time on it. */
  at: string;
  link: TimelineLink | null;
};

export type Moment = Common &
  (
    | { kind: 'session'; did: string; next: string | null; minutes: number | null }
    | { kind: 'note'; icon: NoteIcon; title: string; about: string }
    | { kind: 'photos'; photos: GamePhoto[] }
    | {
        kind: 'milestone';
        title: string;
        about: string | null;
        /** Whose color and icon it has. An emoji is for what the player made up. */
        mark: PlayState | 'added' | { emoji: string; isEvent?: true };
      }
  );

export type TimelineDay = {
  /** Such as 2026-12-24, or 2026-12 or 2026 when the player doesn't know more. */
  day: string;
  /** What was played that day, as far as it is known. */
  minutes: number;
  /** First to last. */
  moments: Moment[];
};

export const timelineFilters = {
  all: 'All',
  session: 'Sessions',
  note: 'Notes',
  milestone: 'Milestones',
} as const;
export type TimelineFilter = keyof typeof timelineFilters;

const dayOf = (at: string) => (at.includes('T') ? today(new Date(at)) : at);
const timeOf = (at: string) => (at.includes('T') ? new Date(at).getTime() : Infinity);

/** Puts what happened under the day it happened on. The order of the list stays, for the days too. */
function groupByDay<T>(list: T[], at: (one: T) => string): [day: string, list: T[]][] {
  const days = new Map<string, T[]>();
  for (const one of list) {
    const day = dayOf(at(one));
    const known = days.get(day);
    if (known) known.push(one);
    else days.set(day, [one]);
  }
  return [...days];
}

/** Two taps on the way to the right play state are one change. */
const soon = 10 * 60_000;

/**
 * Leaves out changes that were taken back within moments, so trying out a play state doesn't fill the
 * timeline. Quick changes in a row become one, from the first state to the last, and nothing when they end
 * where they began.
 */
function settled(changes: TimelineChange[]): TimelineChange[] {
  const list: TimelineChange[] = [];
  for (const change of changes) {
    const last = list.at(-1);
    if (last && timeOf(change.at) - timeOf(last.at) < soon) {
      list.pop();
      if (last.was !== change.state) list.push({ ...change, was: last.was });
    } else list.push(change);
  }
  return list;
}

const unplayed = (state: PlayState | null) => state === null || state === 'notStarted';

/** Whether the day of a change says something about the game, and not only about filling in the library. */
function isMilestone({ was, state, at, source, filledDay }: TimelineChange, game: Game): boolean {
  if (state === 'notStarted' || source === 'file') return false;
  // What an older journal still knew is only good enough for a game that was being played.
  if (source === 'before') return state === 'playing';
  if (state === 'playing') return true;
  if (state === 'beaten') return !game.hidesProgress && (!unplayed(was) || filledDay !== null);
  return !unplayed(was) || dayOf(at) !== dayOf(game.createdAt);
}

/** When the game was added, started and beaten, and the achievements earned. */
function milestonesOf({ game, runs, changes, achievements, events }: TimelineRecords): Moment[] {
  const list: Moment[] = [];
  const run = runs.find(({ isCurrent }) => isCurrent);
  const isLater = run !== undefined && runs[0].id !== run.id;
  list.push({
    kind: 'milestone',
    id: 'start',
    at: isLater ? run.startedAt : game.createdAt,
    title: isLater ? `Started “${runTitle(run, runs)}”` : 'Added to your journal',
    about: null,
    mark: 'added',
    link: null,
  });
  const kept = settled(changes)
    // Another playthrough begins as Playing, which its own line says.
    .filter((change) => change.source !== 'playthrough')
    .filter((change) => isMilestone(change, game));
  // The day the player gave counts for more than the day they told the app.
  const finishedOn = game.hidesProgress ? null : game.finishedOn;
  const lastBeaten = kept.findLast(({ state }) => state === 'beaten');
  let begun = isLater;
  for (const change of kept) {
    const { was, state, at } = change;
    if (change === lastBeaten && finishedOn && finishedOn !== dayOf(at)) continue;
    const again = begun && state === 'playing' && was !== 'started';
    if (state === 'playing') begun = true;
    list.push({
      kind: 'milestone',
      id: `state/${at}`,
      at,
      title:
        state === 'playing'
          ? again
            ? 'Playing again'
            : 'Started playing'
          : stateOf({ kind: game.kind, playState: state }),
      about: null,
      mark: state,
      link: state === 'beaten' ? { kind: 'rating' } : null,
    });
  }
  if (finishedOn && (!lastBeaten || finishedOn !== dayOf(lastBeaten.at))) {
    list.push({
      kind: 'milestone',
      id: 'finished',
      at: finishedOn,
      title: stateOf({ kind: game.kind, playState: 'beaten' }),
      about: null,
      mark: 'beaten',
      link: { kind: 'rating' },
    });
  }
  for (const { id, title, icon, earnedOn } of achievements) {
    if (!earnedOn) continue;
    list.push({
      kind: 'milestone',
      id: `achievement/${id}`,
      at: earnedOn,
      title,
      about: 'Your achievement',
      mark: { emoji: icon },
      link: { kind: 'achievement', id },
    });
  }
  for (const { id, title, icon, notes, day } of events) {
    // Without a day it is in the story, which has a timeline of its own.
    if (!day) continue;
    list.push({
      kind: 'milestone',
      id: `event/${id}`,
      at: day,
      title,
      about: notes && titleOf(notes),
      mark: { emoji: icon, isEvent: true },
      link: { kind: 'event', id },
    });
  }
  return list;
}

/** What it is filed as, such as "Mystery" or the name of the player's own tab. */
function filedAs(entry: Entry, tabs: OwnTab[]): { icon: NoteIcon; name: string } {
  const icon = entry.kind === 'todo' ? 'todo' : (groupOf(entry) ?? 'notes');
  const own = tabs.find(({ id }) => id === entry.tabId)?.name;
  if (entry.kind === 'todo') return { icon, name: 'To-do' };
  const group = groupOf(entry);
  return { icon, name: own ?? (group ? findGroups[group].label : general) };
}

/** Notes and to-dos: once on the day they were written, and once on the day they were done. */
function writtenOf({ entries, ownTabs }: TimelineRecords): Moment[] {
  const list: Moment[] = [];
  for (const entry of entries) {
    // Steps are part of their checklist, which is there itself.
    if (entry.parentId) continue;
    const { id, text, discoveryType, createdAt, doneAt, place } = entry;
    const { icon, name } = filedAs(entry, ownTabs);
    const { count, target } = entry.counter;
    const amount = icon === 'item' && target === null && count !== null ? ` ×${count}` : '';
    const title = (discoveryType === 'code' ? text.trim() : titleOf(text)) + amount;
    const link = { kind: 'entry', id } as const;
    const where = place ? `, ${place}` : '';
    // On the day it was written, that it is done says both.
    if (!doneAt || dayOf(doneAt) !== dayOf(createdAt)) {
      list.push({
        kind: 'note',
        id: `entry/${id}`,
        at: createdAt,
        icon,
        title,
        about: `${name}${where}`,
        link,
      });
    }
    if (doneAt) {
      const done = canSolve(entry) ? 'solved' : 'finished';
      list.push({
        kind: 'note',
        id: `done/${id}`,
        at: doneAt,
        icon: 'done',
        title,
        about: `${name}, ${done}`,
        link,
      });
    }
  }
  return list;
}

const byDay = <T extends { createdAt: string }>(list: T[]) =>
  groupByDay(
    [...list].sort((a, b) => inOrder(a.createdAt, b.createdAt)),
    ({ createdAt }) => createdAt,
  );

/** What else was added on a day: people, places, maps, photos and thoughts. */
function addedOf({ entries, people, places, maps, photos, thoughts }: TimelineRecords): Moment[] {
  const list: Moment[] = [];
  for (const { id, kind, name, description, createdAt } of people) {
    list.push({
      kind: 'note',
      id: `person/${id}`,
      at: createdAt,
      icon: 'person',
      title: name,
      about: [kind === 'group' ? 'Group' : 'Character', description && titleOf(description)]
        .filter(Boolean)
        .join(', '),
      link: { kind: 'person', id },
    });
  }
  // Many are made by typing where something is, so a day has one line for all of them, and what only
  // stands next to a note of that day isn't there at all.
  const said = new Set(
    entries.flatMap((entry) => placeIdsOf(entry).map((id) => `${dayOf(entry.createdAt)} ${id}`)),
  );
  for (const [day, added] of byDay(places)) {
    const news = added.filter(
      ({ id, notes }) =>
        notes !== null || (!said.has(`${day} ${id}`) && !added.some((inside) => inside.parentId === id)),
    );
    if (news.length === 0) continue;
    list.push({
      kind: 'note',
      id: `places/${day}`,
      at: news.at(-1)!.createdAt,
      icon: 'place',
      title: news.map(({ name }) => name).join(', '),
      about: news.length === 1 ? 'Place' : 'Places',
      link: news.length === 1 ? { kind: 'place', id: news[0].id } : { kind: 'places' },
    });
  }
  for (const { id, name, createdAt } of maps) {
    list.push({
      kind: 'note',
      id: `map/${id}`,
      at: createdAt,
      icon: 'place',
      title: name,
      about: 'Map',
      link: { kind: 'map', id },
    });
  }
  // What the buttons do belongs to no day.
  for (const [day, added] of byDay(photos.filter(({ pictureId, isControls }) => pictureId && !isControls))) {
    list.push({
      kind: 'photos',
      id: `photos/${day}`,
      at: added.at(-1)!.createdAt,
      photos: added,
      link: null,
    });
  }
  for (const { id, kind, text, day } of thoughts) {
    list.push({
      kind: 'note',
      id: `thought/${id}`,
      at: day,
      icon: 'journal',
      title: titleOf(text),
      about: thoughtKinds[kind],
      link: { kind: 'thought', id },
    });
  }
  return list;
}

const nothingSaid = 'Played, no note';

/** Sessions, and time that was played without one. */
function playedOf({ sessions, entries, loose }: TimelineRecords): Moment[] {
  const noted = sessions.map((session): Moment => {
    const next = nextOf(session, entries);
    return {
      kind: 'session',
      id: `session/${session.id}`,
      at: session.playedAt,
      did: didIn(session) || (session.hidden.length > 0 ? 'Hidden stopping point' : next ? '' : nothingSaid),
      next: next && toWords(next),
      minutes: session.minutes,
      link: { kind: 'session', id: session.id },
    };
  });
  const silent = loose
    // Less than a minute was most likely a tap by accident.
    .filter(({ isNoted, minutes }) => !isNoted && (minutes === null || minutes >= 1))
    .map(({ id, at, minutes }): Moment => ({
      kind: 'session',
      id: `time/${id}`,
      at,
      did: nothingSaid,
      next: null,
      minutes: minutes === null ? null : Math.floor(minutes),
      link: null,
    }));
  return [...noted, ...silent];
}

/** Everything that happened in one playthrough, day by day, the first day first. */
export function toTimeline(records: TimelineRecords): TimelineDay[] {
  const moments = [
    ...milestonesOf(records),
    ...writtenOf(records),
    ...addedOf(records),
    ...playedOf(records),
  ];
  const minutes = new Map<string, number>();
  for (const { at, minutes: spent } of [
    ...records.sessions.map(({ playedAt, minutes }) => ({ at: playedAt, minutes })),
    ...records.loose,
  ]) {
    minutes.set(dayOf(at), (minutes.get(dayOf(at)) ?? 0) + (spent ?? 0));
  }
  return groupByDay(moments, ({ at }) => at)
    .sort(([a], [b]) => inOrder(a, b))
    .map(([day, list]) => ({
      day,
      minutes: Math.floor(minutes.get(day) ?? 0),
      moments: list.sort((a, b) => {
        const [one, other] = [timeOf(a.at), timeOf(b.at)];
        return one === other ? 0 : one - other;
      }),
    }));
}

const isIn = ({ kind }: Moment, filter: TimelineFilter) =>
  filter === 'all' || kind === filter || (filter === 'note' && kind === 'photos');

/** The timeline with only one kind of moment. Days with nothing left go too. */
export const filterTimeline = (days: TimelineDay[], filter: TimelineFilter): TimelineDay[] =>
  filter === 'all'
    ? days
    : days
        .map((day) => ({ ...day, moments: day.moments.filter((moment) => isIn(moment, filter)) }))
        .filter(({ moments }) => moments.length > 0);

/** How many notes of a day show before the rest folds. One more is no reason to fold. */
const fewNotes = 3;

/** What shows of a day until the player opens it. Sessions, milestones and photos always do. */
export function foldDay(moments: Moment[]): { shown: Moment[]; more: number } {
  const notes = moments.filter(({ kind }) => kind === 'note').length;
  if (notes <= fewNotes + 1) return { shown: moments, more: 0 };
  let left = fewNotes;
  return { shown: moments.filter(({ kind }) => kind !== 'note' || left-- > 0), more: notes - fewNotes };
}

const noon = (day: string) => {
  const [year, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12);
};
const isWholeDay = (day: string) => day.length === 10;

type Break = { from: string; to: string };

/**
 * Every long time without anything. It takes every day of the game and not the filtered ones, or a
 * filter would make breaks where there were none.
 */
export function breaksIn(days: TimelineDay[]): Break[] {
  const known = days.map(({ day }) => day).filter(isWholeDay);
  return known
    .slice(1)
    .map((to, index) => ({ from: known[index], to }))
    .filter((one) => lengthOf(one) !== null);
}

const lengthOf = ({ from, to }: Break) => describeBreak(noon(from).toISOString(), noon(to));

/** "Nothing for 7 weeks", for the longest break between two days on the page, whichever comes first. */
export function breakBetween(breaks: Break[], one: string, other: string): string | null {
  const [from, to] = [one, other].sort();
  const long = (each: Break) => noon(each.to).getTime() - noon(each.from).getTime();
  const [longest] = breaks
    .filter((each) => each.from >= from && each.to <= to)
    .sort((a, b) => long(b) - long(a));
  return longest ? `Nothing for ${lengthOf(longest)}` : null;
}

/** Where each day is on the strip, from 0 to 1. */
export function strip(days: TimelineDay[]): Map<string, number> {
  const times = days.map(({ day }) => noon(day).getTime());
  const [first, last] = [times[0], times[times.length - 1]];
  return new Map(
    days.map(({ day }, index) => [day, last > first ? (times[index] - first) / (last - first) : 0.5]),
  );
}

/** The day nearest to a spot on the strip. */
export function dayAt(places: Map<string, number>, days: TimelineDay[], spot: number): string | null {
  let nearest: string | null = null;
  let least = Infinity;
  for (const { day } of days) {
    const far = Math.abs((places.get(day) ?? 0) - spot);
    if (far < least) [nearest, least] = [day, far];
  }
  return nearest;
}

export type StripMark = { day: string; at: number; mark: Extract<Moment, { kind: 'milestone' }>['mark'] };

/** The last milestone of each day, without those too close to a later one. `apart` is from 0 to 1. */
export function marksOn(days: TimelineDay[], places: Map<string, number>, apart: number): StripMark[] {
  const marks: StripMark[] = [];
  for (const { day, moments } of [...days].reverse()) {
    const last = moments.findLast((moment) => moment.kind === 'milestone' && moment.mark !== 'added');
    if (last?.kind !== 'milestone') continue;
    const at = places.get(day) ?? 0;
    if (marks.length === 0 || marks[marks.length - 1].at - at >= apart)
      marks.push({ day, at, mark: last.mark });
  }
  return marks;
}

const steps = [1, 2, 3, 6, 12, 24, 60, 120];

/** Names of months under the strip, and of years where those come round. At most `most` of them. */
export function monthsOn(days: TimelineDay[], most: number): { label: string; at: number }[] {
  if (days.length < 2) return [];
  const [first, last] = [noon(days[0].day), noon(days[days.length - 1].day)];
  const length = last.getTime() - first.getTime();
  const months = (last.getFullYear() - first.getFullYear()) * 12 + last.getMonth() - first.getMonth();
  const step = steps.find((each) => months / each < most) ?? steps[steps.length - 1];
  const list: { label: string; at: number }[] = [];
  const from = first.getFullYear() * 12 + first.getMonth();
  for (let month = Math.ceil(from / step) * step; month <= from + months; month += step) {
    const start = new Date(Math.floor(month / 12), month % 12, 1, 12);
    const at = Math.max(0, (start.getTime() - first.getTime()) / length);
    const isYear = month % 12 === 0;
    list.push({
      label: isYear ? String(start.getFullYear()) : start.toLocaleDateString(undefined, { month: 'short' }),
      at,
    });
  }
  // The first one is pushed to the edge, where the next can be too close.
  if (list.length > 1 && list[1].at - list[0].at < 1 / (most + 1)) list.shift();
  return list;
}

/** "Sat, Dec 19", with the year when it isn't this one. */
export function nameDay(day: string, now = new Date()): string {
  const date = noon(day);
  if (day.length === 4) return day;
  if (!isWholeDay(day)) return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
  });
}

/** What VoiceOver says about a moment. */
export function sayMoment(moment: Moment): string {
  switch (moment.kind) {
    case 'session':
      return [
        'Session',
        moment.minutes && describePlayTime(moment.minutes),
        moment.did,
        moment.next && `Next: ${moment.next}`,
      ]
        .filter(Boolean)
        .join('. ');
    case 'photos':
      return moment.photos.length === 1 ? 'Photo' : `${moment.photos.length} photos`;
    default:
      return [moment.title, moment.about].filter(Boolean).join('. ');
  }
}

/** What a round sign on the line says: "Dec" over "24", "Dec" over "2026", or only "2026". */
export function signOf(day: string): { small: string; big: string } {
  const [year, month, date] = day.split('-');
  if (!month) return { small: '', big: year };
  const name = new Date(Number(year), Number(month) - 1, 1).toLocaleDateString('en-US', { month: 'short' });
  return { small: name, big: date ? String(Number(date)) : year };
}

/** How the game stood on each day, such as On hold. Null before it was started. */
export function statesOn(days: TimelineDay[]): Map<string, PlayState | null> {
  const states = new Map<string, PlayState | null>();
  let state: PlayState | null = null;
  for (const { day, moments } of days) {
    for (const moment of moments) {
      if (moment.kind === 'milestone' && typeof moment.mark === 'string' && moment.mark !== 'added') {
        state = moment.mark;
      }
    }
    states.set(day, state);
  }
  return states;
}

const weight: Record<Moment['kind'], number> = { milestone: 0, session: 1, note: 2, photos: 3 };

/** The few things that say most about a day, in the order they happened, and how many are left out. */
export function mainMoments(moments: Moment[], most: number): { shown: Moment[]; more: number } {
  const shown = [...moments].sort((a, b) => weight[a.kind] - weight[b.kind]).slice(0, most);
  return { shown: moments.filter((moment) => shown.includes(moment)), more: moments.length - shown.length };
}
