import { cropOf, moveCrop, photoCode, photoIdOf, placePhoto } from '@/domain/picture';
import { currentSitting, describeClock, sittingLength, toMinutes, totalLength } from '@/domain/play-time';
import { openJournal } from '@/storage/journal';

import { useTemporaryJournalPath, digest } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();

/** A journal whose clock only moves when told to. */
async function atNoon() {
  let time = Date.UTC(2026, 0, 1, 12);
  let count = 0;
  const tools = { now: () => new Date(time), newId: () => `id-${++count}`, digest };
  let journal = await openJournal(openNodeDriver(path()), tools);
  const read = async (id: string) => {
    const found = await journal.playTime.find(id);
    return [toMinutes(sittingLength(found, time)), toMinutes(totalLength(found, time))];
  };
  return {
    get journal() {
      return journal;
    },
    read,
    wait: (minutes: number) => (time += minutes * 60_000),
    now: () => new Date(time).toISOString(),
    restart: async () => {
      await journal.close();
      count += 1000;
      journal = await openJournal(openNodeDriver(path()), tools);
    },
  };
}

const stop = { place: 'Mill', doing: null, nextStep: null, accomplished: null, notes: null };

it('keeps counting while the app is closed, and adds up around short breaks', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  await t.journal.playTime.start(id);
  expect((await t.journal.games.find(id))?.playState).toBe('playing');
  t.wait(20);
  await t.restart();
  t.wait(10);
  expect(await t.read(id)).toEqual([30, 30]);
  await t.journal.playTime.pause(id);
  t.wait(60);
  expect(await t.read(id)).toEqual([30, 30]);
  await t.journal.playTime.start(id);
  t.wait(15);
  await t.journal.playTime.pause(id);
  expect(await t.read(id)).toEqual([45, 45]);
  // The next day is a new session, on top of the same total.
  t.wait(20 * 60);
  expect(await t.read(id)).toEqual([0, 45]);
  await t.journal.playTime.start(id);
  t.wait(5);
  expect(await t.read(id)).toEqual([5, 50]);
  await t.journal.close();
});

it('moves the time to the stopping point once, and never counts it twice', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  await t.journal.playTime.start(id);
  t.wait(42);
  expect(await t.journal.playTime.sittingMinutes(id)).toBe(42);
  const session = { ...stop, id: 's', gameId: id, playedAt: t.now(), minutes: 40, timed: true };
  await t.journal.sessions.add(session);
  expect(await t.read(id)).toEqual([0, 40]);
  expect(await t.journal.playTime.running()).toBeNull();
  await t.journal.sessions.edit('s', { ...stop, playedAt: t.now(), minutes: 50 });
  expect(await t.read(id)).toEqual([0, 50]);
  await t.journal.sessions.remove('s');
  expect(await t.read(id)).toEqual([0, 0]);
  await t.journal.sessions.restore('s');
  // Without minutes on it, the time stays with the timer.
  await t.journal.playTime.start(id);
  t.wait(7);
  await t.journal.sessions.add({ ...session, id: 's2', minutes: null });
  expect(await t.read(id)).toEqual([7, 57]);
  await t.journal.close();
});

it('runs one game at a time', async () => {
  const t = await atNoon();
  const a = await t.journal.games.add({ title: 'Lantern Hollow' });
  const b = await t.journal.games.add({ title: 'Tidewatch' });
  await t.journal.playTime.start(a.id);
  t.wait(10);
  expect(await t.journal.playTime.start(b.id)).toMatchObject({ paused: { title: 'Lantern Hollow' } });
  t.wait(3);
  expect(await t.read(a.id)).toEqual([10, 10]);
  expect(await t.read(b.id)).toEqual([3, 3]);
  await t.journal.games.remove(b.id);
  expect(await t.journal.playTime.running()).toBeNull();
  expect(await t.journal.playTime.start(a.id)).toEqual({ started: true, paused: null });
  await t.journal.close();
});

it('asks about a timer left on overnight instead of counting it', async () => {
  const t = await atNoon();
  const a = await t.journal.games.add({ title: 'Lantern Hollow' });
  const b = await t.journal.games.add({ title: 'Tidewatch' });
  await t.journal.playTime.start(a.id);
  t.wait(7 * 60);
  expect(await t.journal.playTime.sittingMinutes(a.id)).toBeNull();
  await t.journal.playTime.keepGoing(a.id);
  expect(await t.journal.playTime.sittingMinutes(a.id)).toBe(420);
  t.wait(9 * 60);
  expect(await t.journal.playTime.start(b.id)).toMatchObject({ started: false, forgotten: { gameId: a.id } });
  await t.journal.playTime.setSitting(a.id, 90);
  expect(await t.journal.playTime.running()).toBeNull();
  expect((await t.read(a.id))[1]).toBe(90);
  await t.journal.close();
});

it('can be corrected by hand, running or not', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  await t.journal.playTime.setTotal(id, 40 * 60);
  await t.journal.playTime.start(id);
  t.wait(10);
  await t.journal.playTime.setSitting(id, 25);
  t.wait(5);
  expect(await t.read(id)).toEqual([30, 2430]);
  await t.journal.playTime.pause(id);
  await t.journal.playTime.setSitting(id, 20);
  expect(await t.read(id)).toEqual([20, 2420]);
  await t.journal.playTime.setTotal(id, 0);
  expect(await t.read(id)).toEqual([20, 0]);
  await t.journal.close();
});

it('never shows negative time when the clock was turned back', () => {
  const play = { id: 'a', startedAt: '2026-01-01T12:00:00.000Z', endedAt: null, confirmedAt: null };
  const now = Date.UTC(2026, 0, 1, 11);
  expect(currentSitting([play], now)).toEqual([play]);
  expect(sittingLength({ plays: [play], otherMinutes: 0 }, now)).toBe(0);
  expect(describeClock(3_729_999)).toBe('1:02:09');
});

const photo = (data: string) => ({ data, width: 400, height: 300 });

it('keeps a photo with its game and in the backup, and drops it once nothing uses it', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  await t.journal.games.setPhoto(id, 'cover', photo('Zmlyc3Q='));
  const { cover } = (await t.journal.games.find(id))!;
  const first = photoIdOf(cover)!;
  await t.journal.games.setPhoto(id, 'cover', photo('c2Vjb25k'));
  await t.journal.games.setPictures(id, { cover: photoCode(first, { x: 0.2, y: 1, zoom: 2 }) });
  await t.restart();
  expect(await t.journal.games.findPhoto(first)).toEqual(photo('Zmlyc3Q='));
  const { pictures } = JSON.parse(await t.journal.backup.create()).tables;
  expect(pictures).toMatchObject([{ id: first, data: 'Zmlyc3Q=' }]);
  await t.journal.games.remove(id);
  await t.restart();
  await t.journal.games.restore(id);
  expect(await t.journal.games.findPhoto(first)).not.toBeNull();
  await t.journal.games.setPictures(id, { cover: null });
  await t.restart();
  expect(await t.journal.games.findPhoto(first)).toBeNull();
  await t.journal.close();
});

it('lets the banner follow the cover until it has a photo of its own', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  const banner = async () => (await t.journal.games.find(id))!.banner;
  await t.journal.games.setPhoto(id, 'cover', photo('YQ=='));
  const cover = photoIdOf((await t.journal.games.find(id))!.cover)!;
  await t.journal.games.setPictures(id, { banner: photoCode(cover, { x: 0, y: 0, zoom: 3 }) });
  await t.journal.games.setPhoto(id, 'cover', photo('Yg=='));
  expect(await banner()).toBeNull();
  await t.journal.games.setPhoto(id, 'banner', photo('Yw=='));
  const own = await banner();
  await t.journal.games.setPhoto(id, 'cover', photo('ZA=='));
  expect(await banner()).toBe(own);
  await t.journal.close();
});

it('fills every shape with the same crop, and never shows past the edge', () => {
  const size = { width: 400, height: 300 };
  const crop = cropOf(photoCode('p', { x: 1, y: 0.5, zoom: 1.5 }));
  for (const box of [
    { width: 382, height: 188 },
    { width: 951, height: 188 },
    { width: 56, height: 75 },
  ]) {
    const { left, top, width, height } = placePhoto(size, box, crop);
    expect(left).toBeCloseTo(box.width - width);
    expect(top).toBeCloseTo((box.height - height) / 2);
    expect(width / height).toBeCloseTo(4 / 3);
    expect(Math.min(width / box.width, height / box.height)).toBeCloseTo(1.5);
  }
  expect(cropOf('photo:p@9,-1,none')).toEqual({ x: 1, y: 0, zoom: 1 });
  expect(photoIdOf('peaks.light')).toBeNull();
});

it('moves with the finger and stops at the edges', () => {
  const size = { width: 400, height: 300 };
  const box = { width: 100, height: 100 };
  const start = { x: 0.5, y: 0.5, zoom: 2 };
  const before = placePhoto(size, box, start);
  const after = placePhoto(size, box, moveCrop(size, box, start, { x: 10, y: -5, scale: 1 }));
  expect(after.left - before.left).toBeCloseTo(10);
  expect(after.top - before.top).toBeCloseTo(-5);
  expect(moveCrop(size, box, start, { x: 9999, y: -9999, scale: 0.01 })).toMatchObject({ x: 0, zoom: 1 });
});
