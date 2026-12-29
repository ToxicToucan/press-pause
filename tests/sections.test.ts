import { applyView, fromSections, sections, toSections, viewOf } from '@/domain/games/sections';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();

it('shows everything until something is hidden, and survives saving', () => {
  const all = toSections(null);
  expect(all.map(({ id }) => id)).toEqual(Object.keys(sections));
  expect(viewOf(all)).toBe('everything');

  const simple = applyView(all, 'simple');
  expect(viewOf(toSections(fromSections(simple)))).toBe('simple');
  expect(viewOf(applyView(simple, 'everything'))).toBe('everything');
});

it('reads an arrangement from another version without losing a part', () => {
  const read = toSections('status,-photos,maps,-journal,status');
  const saved = read.filter(({ id }) => ['status', 'photos', 'journal'].includes(id));
  expect(saved).toEqual([
    { id: 'status', shown: true },
    { id: 'photos', shown: false },
    { id: 'journal', shown: true },
  ]);
  expect(read).toHaveLength(Object.keys(sections).length);
  expect(viewOf(read)).toBeNull();
});

it('puts a part added since next to the one it belongs with', () => {
  const [before, after] = ['stops,journal', 'links,rating,-status'];
  expect(fromSections(toSections(`${before},${after}`))).toBe(
    `goals,stops,maps,journal,photos,guides,${after},details,controls`,
  );
  // Places and people have tabs of their own now.
  const simple = 'journal,stops,-places,-people,-links,-rating,status';
  expect(viewOf(toSections(simple))).toBe('simple');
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
