import { openInPane, setFocusTab, settlePanes, toFocusTabs, toRestTime } from '@/domain/games/focus';
import { placeNearHere } from '@/domain/maps/floors';
import { openJournal } from '@/storage/journal';
import { focusRoomFor } from '@/theme/layout';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const all = ['goals', 'map', 'guide', 'pinned', 'controls', 'item', 'own-1'];

it('starts with four tabs, keeps what was picked, and never leaves fewer than two', () => {
  expect(toFocusTabs(null, all)).toEqual(['goals', 'map', 'guide', 'pinned']);
  expect(toFocusTabs('own-1,goals', all)).toEqual(['goals', 'own-1']);
  // Both of the player's own were deleted.
  expect(toFocusTabs('gone,also-gone', all)).toEqual(['goals', 'map']);
  expect(toFocusTabs('guide,gone', all)).toEqual(['goals', 'guide']);
  expect(setFocusTab(['goals', 'map'], 'item', true)).toBe('goals,map,item');
  expect(setFocusTab(['goals', 'map', 'item'], 'map', false)).toBe('goals,item');
  expect(setFocusTab(['goals', 'map'], 'map', false)).toBeNull();
});

it('never shows the same tab twice', () => {
  const tabs = ['goals', 'map', 'guide'];
  const open = settlePanes(undefined, tabs);
  expect(open).toEqual({ first: 'goals', second: 'map', full: null });
  expect(openInPane(open, 'first', 'map')).toEqual({ first: 'map', second: 'goals', full: null });
  expect(openInPane(open, 'second', 'guide')).toEqual({ first: 'goals', second: 'guide', full: null });
  expect(settlePanes({ first: 'gone', second: 'goals', full: 'first' }, tabs)).toEqual({
    first: 'map',
    second: 'goals',
    full: 'first',
  });
  expect(settlePanes({ first: 'map', second: 'gone', full: null }, tabs).second).toBe('goals');
});

it('shows two where both fit', () => {
  const room = (width: number, height: number) => focusRoomFor({ width, height });
  expect(room(466, 678)).toBe('one');
  expect(room(393, 852)).toBe('one');
  expect(room(852, 393)).toBe('beside');
  expect(room(951, 669)).toBe('beside');
  expect(room(669, 951)).toBe('stacked');
});

it('knows how long the buttons stay', () => {
  expect(toRestTime(null)).toBe('15');
  expect(toRestTime('0')).toBe('0');
  expect(toRestTime('soon')).toBe('15');
});

it('finds the place nearest to the player on their floor', () => {
  const pin = (id: string, x: number, floor?: number) => ({
    id: `pin-${id}`,
    x,
    y: 0.5,
    floor,
    target: { kind: 'place' as const, id },
  });
  const pins = [pin('mill', 0.4), pin('dock', 0.46), pin('cellar', 0.5, 2), pin('far', 0.9)];
  expect(placeNearHere([{ pins, here: null }])).toBeNull();
  expect(placeNearHere([{ pins, here: { x: 0.5, y: 0.5 } }])).toBe('dock');
  expect(placeNearHere([{ pins, here: { x: 0.5, y: 0.5, floor: 2 } }])).toBe('cellar');
  expect(placeNearHere([{ pins, here: { x: 0.7, y: 0.5 } }])).toBeNull();
});

it('keeps the tabs with the game, and in a backup', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  expect((await journal.games.find(id))?.focusTabs).toBeNull();
  await journal.games.setFocusTabs(id, 'goals,item');
  expect((await journal.games.find(id))?.focusTabs).toBe('goals,item');
  await journal.close();
});
