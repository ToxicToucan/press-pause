import {
  blankEvent,
  parseEvent,
  placeInStory,
  signOfStory,
  storyOf,
  type EventDetails,
} from '@/domain/journal/event';
import { sayMoment } from '@/domain/games/timeline';
import { openJournal } from '@/storage/journal';
import { timelineOf } from '@/storage/timeline';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();

async function withGame() {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const add = (title: string, more: Partial<EventDetails> = {}, at?: number) =>
    journal.events.add(id, { ...blankEvent, title, ...more }, at);
  const story = async () => storyOf(await journal.events.list(id)).map(({ title }) => title);
  return { journal, id, add, story };
}

const dates = (...all: (string | null)[]) => all.map((storyDate) => ({ storyDate }));

it('needs only what happened, and has one kind of date', () => {
  expect(parseEvent({ ...blankEvent, title: ' The  flood ' })).toEqual({ ...blankEvent, title: 'The flood' });
  expect(() => parseEvent(blankEvent)).toThrow('what happened');
  expect(parseEvent({ ...blankEvent, title: 'A', day: '2026-12', storyDate: 'Year 1' })).toMatchObject({
    day: '2026-12',
    storyDate: null,
  });
});

it('finds the place of a date by its numbers, and leaves the rest to the player', () => {
  const story = dates('Year 988', 'Year 1012', null, 'The war');
  expect(placeInStory('Year 990', story)).toBe(1);
  expect(placeInStory('year 1,012', story)).toBe(2);
  expect(placeInStory('Year 1', story)).toBe(0);
  expect(placeInStory('the war', story)).toBe(4);
  expect(placeInStory('Day 3', story)).toBeNull();
  expect(placeInStory('', story)).toBeNull();
  expect(placeInStory('200 BC', dates('300 BC', '100 BC'))).toBe(1);
  expect(placeInStory('Day 2, 10:00', dates('Day 2, 9:00', 'Day 3'))).toBe(1);
});

it('fits a date in a round sign, or leaves it to the words', () => {
  expect(signOfStory('Year 988')).toEqual({ small: 'Year', big: '988' });
  expect(signOfStory('1012')).toEqual({ small: '', big: '1012' });
  expect(signOfStory('Act 2, night')).toEqual({ small: 'Act 2, night', big: '' });
  expect(signOfStory('The third winter')).toBeNull();
  expect(signOfStory(null)).toBeNull();
});

it('keeps the story in the order of the player', async () => {
  const { journal, id, add, story } = await withGame();
  const flood = await add('Flood');
  const war = await add('War');
  const start = await add('Start', {}, 0);
  expect(await story()).toEqual(['Start', 'Flood', 'War']);
  await journal.events.order(id, [war, flood]);
  // One that wasn't named isn't lost.
  expect(await story()).toEqual(['War', 'Flood', 'Start']);
  await journal.events.edit(start, { ...blankEvent, title: 'The start' }, 1);
  expect(await story()).toEqual(['War', 'The start', 'Flood']);
  // Changing only the words moves nothing.
  await journal.events.edit(war, { ...blankEvent, title: 'The war' });
  expect(await story()).toEqual(['The war', 'The start', 'Flood']);
  await journal.events.remove(start);
  expect(await story()).toEqual(['The war', 'Flood']);
  await journal.events.restore(start);
  expect(await story()).toEqual(['The war', 'The start', 'Flood']);
  await journal.close();
});

it('puts a real day between what the player did, and a story date only in the story', async () => {
  const { journal, id, add, story } = await withGame();
  await add('Flood', { storyDate: 'Year 988' });
  const tv = await add('New TV', { day: '2020-05-01' });
  const days = (await timelineOf(journal, id))!;
  expect(days[0].day).toBe('2020-05-01');
  expect(days[0].moments.map(sayMoment).join()).toContain('New TV');
  expect(JSON.stringify(days)).not.toContain('Flood');
  expect(await story()).toEqual(['Flood']);
  await journal.events.edit(tv, { ...blankEvent, title: 'Old TV', storyDate: 'Day 1' });
  expect(await story()).toEqual(['Flood', 'Old TV']);
  await journal.close();
});

it('starts empty in another playthrough', async () => {
  const { journal, id, add, story } = await withGame();
  const flood = await add('Flood');
  await journal.playthroughs.start(id, { kind: 'replay', name: null, keepLinks: false });
  expect(await story()).toEqual([]);
  await expect(journal.events.edit(flood, { ...blankEvent, title: 'A' })).rejects.toThrow('no longer here');
  await journal.close();
});

it('keeps a hidden date out of everything but a look behind it', async () => {
  const { journal, id, add } = await withGame();
  const flood = await add('Flood', { storyDate: 'Year 988', notes: 'The [[Mill]] is gone' });
  await journal.hidden.set(id, 'event', flood, { parts: ['date', 'notes'], label: null });
  const shown = JSON.stringify([await journal.events.list(id), await journal.search.records()]);
  expect(shown).toContain('Flood');
  expect(shown).not.toContain('988');
  expect(shown).not.toContain('gone');
  expect(await journal.events.reveal(flood)).toMatchObject({ storyDate: 'Year 988' });
  await journal.close();
});
