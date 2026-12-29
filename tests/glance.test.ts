import { widgetArtSize } from '@/components/pictures/widget-art';
import { glanceColors } from '@/domain/app/glance';
import { followJournal, readGlance, type Sent } from '@/state/glance';
import { openJournal, type Journal } from '@/storage/journal';

import { contrast } from '@/theme/cover-colors';
import { themeIds, themes } from '@/theme/themes';

import app from '../app.json';
import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const hour = 3_600_000;
const noon = Date.UTC(2026, 0, 1, 12);
const session = { place: null, doing: null, accomplished: null, notes: null, minutes: null };
let journal: Journal;
let time: number;

beforeEach(async () => {
  time = noon;
  journal = await openJournal(openNodeDriver(path()), { ...fakeTools(), now: () => new Date(time) });
});
afterEach(() => journal.close());

const add = async (title: string) => (await journal.games.add({ title })).id;
const read = () => readGlance(journal, time);

it('has nothing to show without a game', async () => {
  expect((await read()).content).toMatchObject({ gameId: null, title: null, next: null, clock: null });
});

it('counts from one fixed moment while the timer is on, and stands still while it is paused', async () => {
  const id = await add('Lantern Hollow');
  await journal.playTime.start(id);
  const first = (await read()).content.clock!;
  expect(first).toMatchObject({ isRunning: true, countsFrom: noon, asksAt: noon + 6 * hour });
  time += 10 * 60_000;
  // The same answer later on, so the phone isn't told again.
  expect((await read()).content.clock).toEqual(first);

  await journal.playTime.pause(id);
  time += hour;
  expect((await read()).content.clock).toMatchObject({ isRunning: false, length: 600, asksAt: null });

  await journal.playTime.start(id);
  const again = (await read()).content.clock!;
  expect(again).toMatchObject({ isRunning: true, countsFrom: time - 600_000 });
  expect(again.id).not.toBe(first.id);

  time += 7 * hour;
  await journal.playTime.keepGoing(id);
  const confirmed = (await read()).content.clock!;
  expect(confirmed.asksAt).toBe(time + 6 * hour);
  expect(confirmed.id).not.toBe(again.id);

  await journal.playTime.end(id);
  expect((await read()).content.clock).toBeNull();
});

it('shows the game with the timer on before others', async () => {
  const lantern = await add('Lantern Hollow');
  time += 1000;
  await journal.games.setStatus(await add('Tidewatch'), { playState: 'playing' });
  expect((await read()).content.title).toBe('Tidewatch');
  await journal.playTime.start(lantern);
  expect((await read()).content.title).toBe('Lantern Hollow');
});

it('says what is next in the player’s own words, and never what is hidden', async () => {
  const id = await add('Lantern Hollow');
  await journal.games.setStatus(id, { playState: 'playing' });
  const next = async () => {
    const { nextLabel, next: text } = (await read()).content;
    return [nextLabel, text];
  };
  expect(await next()).toEqual([null, null]);

  const secret = await journal.entries.add({ gameId: id, kind: 'todo', text: 'Accuse the ferryman' });
  expect(await next()).toEqual(['Still to do', 'Accuse the ferryman']);
  await journal.hidden.set(id, 'entry', secret.id, { parts: ['text'], label: null });
  expect(await next()).toEqual([null, null]);

  await journal.sessions.add({
    ...session,
    id: 's',
    gameId: id,
    place: 'The pier',
    nextStep: 'Ring the bell',
    playedAt: new Date(time).toISOString(),
  });
  expect(await next()).toEqual(['Where you were going', 'Ring the bell']);
  await journal.hidden.set(id, 'session', 's', { parts: ['nextStep'], label: null });
  expect(await next()).toEqual(['Where you stopped', 'The pier']);
  expect(JSON.stringify(await read())).not.toMatch(/ferryman|bell/);
});

it('keeps the name off the Lock Screen until the player turns it on', async () => {
  expect(await read()).toMatchObject({ isLive: true, isNamedWhenLocked: false });
  await journal.settings.set('namedWhenLocked', 'on');
  await journal.settings.set('islandTimer', 'off');
  expect(await read()).toMatchObject({ isLive: false, isNamedWhenLocked: true });
});

it('tells the phone once per change, and stops when asked', async () => {
  const shown: Sent[] = [];
  const stop = followJournal(journal, { show: (json) => void shown.push(JSON.parse(json)) });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 400));
  const id = await add('Lantern Hollow');
  await journal.playTime.start(id);
  await settle();
  expect(shown).toHaveLength(1);
  expect(shown[0].content.title).toBe('Lantern Hollow');

  // Nothing about it is shown outside the app.
  await journal.settings.set('buzz', 'off');
  await settle();
  expect(shown).toHaveLength(1);

  await journal.playTime.pause(id);
  await settle();
  expect(shown.at(-1)!.content.clock!.isRunning).toBe(false);
  stop();
  await journal.playTime.end(id);
  await settle();
  expect(shown).toHaveLength(2);
});

it('is part of the build', () => {
  expect(app.expo.plugins).toContain('./plugins/with-glance');
});

it('draws the pixel art of a game without a cover, and uses the player’s photo instead', async () => {
  const id = await add('Lantern Hollow');
  await journal.games.setStatus(id, { playState: 'playing' });
  const { scene } = (await read()).content;
  expect(scene).toMatch(/^[0-3]+$/);
  expect(scene).toHaveLength(widgetArtSize.columns * widgetArtSize.rows);

  await journal.games.setPhoto(id, 'cover', { data: 'cGhvdG8=', width: 3, height: 4 });
  expect(await read()).toMatchObject({ content: { scene: null }, cover: { data: 'cGhvdG8=' } });
});

it('keeps the timer readable on the black of the Island in every theme', () => {
  for (const id of themeIds) {
    const colors = glanceColors(themes[id], 'light');
    expect(contrast(colors.playingOnBlack, '#000000')).toBeGreaterThan(4.4);
    expect(contrast(colors.pausedOnBlack, '#000000')).toBeGreaterThan(4.4);
    expect(contrast(colors.playing, colors.onPlaying)).toBeGreaterThan(4.4);
    expect(contrast(colors.paused, colors.onPaused)).toBeGreaterThan(4.4);
  }
});
