import {
  applyView,
  arrange,
  fromSections,
  fronts,
  placeSection,
  sections,
  sideOf,
  splitSections,
  toSections,
  viewOf,
} from '@/domain/games/sections';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();

const ids = (list: { id: string }[]) => list.map(({ id }) => id);
const nothing = (id: string) => ['maps', 'photos', 'controls'].includes(id);

it('starts with what is used most, and has a line in More for the rest', () => {
  const all = toSections(null);
  expect(ids(all)).toEqual(Object.keys(sections));
  expect(viewOf(all)).toBe('everything');
  expect(splitSections(all, () => false)).toEqual({
    front: ['goals', 'stops', 'guides', 'journal', 'maps', 'photos'],
    more: ['status', 'rating', 'links', 'details', 'controls'],
  });
  expect(viewOf(toSections(fromSections(applyView('simple'))))).toBe('simple');
});

it('keeps what is empty in More until something is in it, or the player wants it on the page', () => {
  const all = toSections(null);
  expect(splitSections(all, nothing).front).toEqual(['goals', 'stops', 'guides', 'journal']);
  expect(splitSections(all, nothing).more.slice(-2)).toEqual(['maps', 'photos']);
  const kept = toSections(fromSections(placeSection(all, 'maps', true)));
  expect(splitSections(kept, nothing).front).toContain('maps');
  const away = toSections(fromSections(placeSection(kept, 'maps', false)));
  expect(splitSections(away, () => false).more).toContain('maps');
});

it('reads an arrangement from another version without losing a part', () => {
  const read = toSections('status,-photos,maps,-journal,status,later');
  expect(read).toHaveLength(Object.keys(sections).length);
  expect(read.find(({ id }) => id === 'status')).toEqual({ id: 'status', shown: true });
  expect(read.find(({ id }) => id === 'photos')).toEqual({ id: 'photos', shown: false });
  // It always shows.
  expect(read.find(({ id }) => id === 'journal')).toEqual({ id: 'journal', shown: true });
  expect(viewOf(read)).toBeNull();
});

it('leaves a page the player arranged as it was', () => {
  const own = toSections('stops,maps,journal,-photos,links,rating,status,goals,details,controls');
  const { front, more } = splitSections(own, nothing);
  // An empty box was there before too. Controls never had one.
  expect(front).toEqual([
    'stops',
    'guides',
    'maps',
    'journal',
    'links',
    'rating',
    'status',
    'goals',
    'details',
  ]);
  expect(more).toEqual(['photos', 'controls']);
  expect(fromSections(toSections(fromSections(own)))).toBe(fromSections(own));
});

it('gives a page that was never arranged by hand what took its place', () => {
  const full = 'goals,stops,maps,journal,photos,links,rating,status,details,controls';
  expect(viewOf(toSections(full))).toBe('everything');
  for (const simple of [
    'goals,stops,journal,maps,status,details,controls,-photos,-links,-rating',
    'goals,stops,maps,journal,-photos,-links,-rating,status,details,controls',
  ])
    expect(viewOf(toSections(simple))).toBe('simple');
  const detective = 'goals,maps,journal,stops,photos,links,status,rating,details,controls';
  expect(fromSections(toSections(detective))).toBe(arrange(fronts.detective));
});

it('remembers the column of a box, which is on the usual side until it is moved', () => {
  expect(sideOf({ id: 'journal' })).toBe('left');
  expect(sideOf({ id: 'guides' })).toBe('right');
  const moved = toSections(null).map((one) =>
    one.id === 'guides' ? { ...one, side: 'left' as const } : one,
  );
  const read = toSections(fromSections(moved)).find(({ id }) => id === 'guides')!;
  expect(sideOf(read)).toBe('left');
});

it('arranges one game without touching the others, and can go back', async () => {
  const { games, settings, close } = await openJournal(openNodeDriver(path()), fakeTools());
  const one = await games.add({ title: 'Tidewatch' });
  const other = await games.add({ title: 'Glass Orchard' });
  await settings.set('gameSections', 'status,-people');
  await games.setSections(one.id, 'journal,-photos');
  expect((await games.find(one.id))?.sections).toBe('journal,-photos');
  expect((await games.find(other.id))?.sections).toBeNull();
  await games.setStatus(one.id, { favorite: true });
  expect((await games.find(one.id))?.sections).toBe('journal,-photos');
  await games.setSections(one.id, null);
  expect((await games.find(one.id))?.sections).toBeNull();
  await close();
});
