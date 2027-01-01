import { blankEntry, type EntryDetails } from '@/domain/journal/entry';
import {
  breakBetween,
  breaksIn,
  dayAt,
  filterTimeline,
  foldDay,
  mainMoments,
  marksOn,
  monthsOn,
  nameDay,
  sayMoment,
  signOf,
  statesOn,
  strip,
  type Moment,
  type TimelineDay,
} from '@/domain/games/timeline';
import { openJournal } from '@/storage/journal';
import { timelineOf } from '@/storage/timeline';

import { digest, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();

/** A journal whose clock the test sets. */
async function openAt(first: string) {
  const clock = { now: new Date(`${first}T12:00:00`) };
  let count = 0;
  const journal = await openJournal(openNodeDriver(path()), {
    now: () => clock.now,
    newId: () => `id-${String(++count).padStart(4, '0')}`,
    digest,
  });
  const goTo = (day: string, time = '12:00') => {
    clock.now = new Date(`${day}T${time}:00`);
  };
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const write = (text: string, more: Partial<EntryDetails> = {}) =>
    journal.entries.add({ ...blankEntry, kind: 'discovery', text, gameId: id, ...more });
  const play = (notes: string, minutes: number | null, nextStep: string | null = null) =>
    journal.sessions.add({
      ...{ id: `s-${++count}`, gameId: id, place: null, doing: null, accomplished: null },
      ...{ nextStep, notes, playedAt: clock.now.toISOString(), minutes },
    });
  const read = async () => (await timelineOf(journal, id))!;
  /** "2026-03-02: Added to your journal | Got in" */
  const told = async () =>
    (await read()).map(({ day, moments }) => `${day}: ${moments.map(sayMoment).join(' | ')}`);
  return { ...journal, id, goTo, write, play, read, told };
}

it('has everything of a game in the order it happened', async () => {
  const { games, entries, reviews, id, goTo, write, play, told, read } = await openAt('2026-03-02');
  await games.setStatus(id, { playState: 'playing' });
  goTo('2026-03-02', '13:00');
  await play('Got into the castle', 45, 'Find the key');
  goTo('2026-03-05');
  const door = await write('A **locked** door', { discoveryType: 'mystery', place: 'Castle' });
  goTo('2026-03-08');
  await entries.setDone(door.id, true);
  goTo('2026-06-01');
  await games.setStatus(id, { playState: 'beaten' });
  await reviews.add(id, { kind: 'later', text: 'Loved it', day: '2026-06-02' });
  expect(await told()).toEqual([
    '2026-03-02: Added to your journal | Started playing | Session. 45 min. Got into the castle. Next: Find the key',
    '2026-03-05: A locked door. Mystery, Castle',
    '2026-03-08: A locked door. Mystery, solved',
    '2026-06-01: Beaten',
    expect.stringMatching(/^2026-06-02: Loved it/),
  ]);
  expect((await read())[0].minutes).toBe(45);
});

it('only counts a change of play state that says something about the game', async () => {
  const { games, id, goTo, told } = await openAt('2026-03-02');
  // Sorting the library on the day a game was added isn't playing it.
  await games.setStatus(id, { playState: 'onHold' });
  goTo('2026-03-03');
  // Two taps on the way to the right one.
  await games.setStatus(id, { playState: 'dropped' });
  goTo('2026-03-03', '12:01');
  await games.setStatus(id, { playState: 'playing' });
  goTo('2026-04-01');
  await games.setStatus(id, { playState: 'onHold' });
  goTo('2026-05-01');
  await games.setStatus(id, { playState: 'playing' });
  expect(await told()).toEqual([
    '2026-03-02: Added to your journal',
    '2026-03-03: Started playing',
    '2026-04-01: On hold',
    '2026-05-01: Playing again',
  ]);
});

it('puts Beaten on the day the player gave, also when that is only a month', async () => {
  const { games, id, goTo, told, read } = await openAt('2026-03-02');
  await games.setStatus(id, { playState: 'playing' });
  goTo('2026-05-20');
  await games.setStatus(id, { playState: 'beaten' });
  await games.setStatus(id, { finishedOn: '2026-04' });
  expect(await told()).toEqual(['2026-03-02: Added to your journal | Started playing', '2026-04: Beaten']);
  expect(breaksIn(await read())).toEqual([]);
  expect(nameDay('2026-04', new Date())).toBe('April 2026');
});

it('never shows what is hidden', async () => {
  const { hidden, id, goTo, write, play, read } = await openAt('2026-03-02');
  goTo('2026-03-04');
  const secret = await write('Oren is the ferryman', { discoveryType: 'mystery' });
  const session = await play('The ferryman lied', 30);
  expect(JSON.stringify(await read())).toContain('ferryman');
  await hidden.set(id, 'entry', secret.id, { parts: ['text'], label: null });
  await hidden.set(id, 'session', session.id, { parts: ['notes'], label: null });
  expect(JSON.stringify(await read())).not.toContain('ferryman');
});

it('keeps to the playthrough that is open, and is gone with its game', async () => {
  const journal = await openAt('2026-03-02');
  const { playthroughs, id, goTo, write, told } = journal;
  await write('From the first time');
  goTo('2026-07-01');
  await playthroughs.start(id, { name: 'Again', kind: 'replay', keepLinks: false } as never);
  await write('From the second time');
  const lines = (await told()).join('\n');
  expect(lines).toContain('2026-07-01: Started “Again”');
  expect(lines).toContain('From the second time');
  expect(lines).not.toContain('first time');
  expect(await timelineOf(journal, 'nobody')).toBeNull();
});

const note = (id: string): Moment => ({
  ...{ kind: 'note', id, at: '2026-03-02', icon: 'notes', title: id, about: 'General', link: null },
});
const milestone = (id: string): Moment => ({
  ...{ kind: 'milestone', id, at: '2026-03-02', title: id, about: null, mark: 'playing', link: null },
});
const dayWith = (day: string, ...moments: Moment[]): TimelineDay => ({ day, minutes: 0, moments });

it('folds a day with many notes, but never a milestone and never a single note', () => {
  const four = ['a', 'b', 'c', 'd'].map(note);
  expect(foldDay(four).more).toBe(0);
  const { shown, more } = foldDay([...four, milestone('m'), note('e')]);
  expect(more).toBe(2);
  expect(shown.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'm']);
});

it('filters, and only names breaks in which nothing happened at all', () => {
  const days = [
    dayWith('2026-01-01', milestone('m')),
    dayWith('2026-01-20', note('a')),
    dayWith('2026-02-08', milestone('n')),
    dayWith('2026-05-01', note('b')),
  ];
  const shown = filterTimeline(days, 'milestone');
  expect(shown.map(({ day }) => day)).toEqual(['2026-01-01', '2026-02-08']);
  const breaks = breaksIn(days);
  expect(breakBetween(breaks, '2026-02-08', '2026-01-01')).toBeNull();
  expect(breakBetween(breaks, '2026-05-01', '2026-02-08')).toMatch(/^Nothing for /);
});

it('lays the days out on the strip', () => {
  const days = [
    dayWith('2026-01-01', milestone('m')),
    dayWith('2026-01-02', milestone('n')),
    dayWith('2026-03-01', note('a')),
    dayWith('2026-04-11', milestone('o')),
  ];
  const places = strip(days);
  expect([...places.values()].map((at) => Math.round(at * 100))).toEqual([0, 1, 59, 100]);
  expect(dayAt(places, days, 0.7)).toBe('2026-03-01');
  // The finger passes by what the filter took away.
  expect(dayAt(places, filterTimeline(days, 'milestone'), 0.7)).toBe('2026-04-11');
  expect(marksOn(days, places, 0.05).map(({ day }) => day)).toEqual(['2026-04-11', '2026-01-02']);
  expect(monthsOn(days, 6).map(({ label }) => label)).toEqual(['2026', 'Feb', 'Mar', 'Apr']);
  expect(monthsOn(days, 2).length).toBeLessThanOrEqual(2);
  // A game with a single day has no strip, and nothing divides by zero.
  expect([...strip(days.slice(0, 1)).values()]).toEqual([0.5]);
});

it('says for the line from left to right how the game stood, and the main things of a day', async () => {
  const { games, id, goTo, write, play, read } = await openAt('2026-03-02');
  goTo('2026-03-04');
  await games.setStatus(id, { playState: 'playing' });
  for (const text of ['One', 'Two', 'Three']) await write(text);
  await play('Got in', 30);
  goTo('2026-03-09');
  await write('Four');
  goTo('2026-03-12');
  await games.setStatus(id, { playState: 'onHold' });
  const days = await read();
  expect([...statesOn(days)]).toEqual([
    ['2026-03-02', null],
    ['2026-03-04', 'playing'],
    ['2026-03-09', 'playing'],
    ['2026-03-12', 'onHold'],
  ]);
  const { shown, more } = mainMoments(days[1].moments, 3);
  expect(shown.map(({ kind }) => kind).sort()).toEqual(['milestone', 'note', 'session']);
  expect(more).toBe(2);
  expect(shown).toEqual(days[1].moments.filter((moment) => shown.includes(moment)));
});

it('puts a day in a round sign', () => {
  expect(signOf('2026-12-04')).toEqual({ small: 'Dec', big: '4' });
  expect(signOf('2026-12')).toEqual({ small: 'Dec', big: '2026' });
  expect(signOf('2026')).toEqual({ small: '', big: '2026' });
});
