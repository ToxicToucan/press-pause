import { mergeGoalChanges } from '@/components/session/goals-form';
import { goalsOf } from '@/domain/journal/entry';
import { picturesOf } from '@/domain/games/game';
import {
  cropOf,
  fittingOf,
  moveCrop,
  photoCode,
  photoIdOf,
  placePhoto,
  showsWhole,
} from '@/domain/pictures/picture';
import { describeClock, sittingLength, toMinutes, totalLength } from '@/domain/sessions/play-time';
import { nowPlaying, type NowPicked } from '@/domain/games/library';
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

it('keeps counting while the app is closed, and one session through every break', async () => {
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
  // Only End session ends it, so the next day is still the same one.
  t.wait(20 * 60);
  expect(await t.read(id)).toEqual([45, 45]);
  await t.journal.playTime.start(id);
  t.wait(5);
  expect(await t.read(id)).toEqual([50, 50]);
  await t.journal.playTime.end(id);
  expect(await t.journal.playTime.running()).toBeNull();
  expect(await t.read(id)).toEqual([0, 50]);
  await t.journal.playTime.start(id);
  t.wait(5);
  expect(await t.read(id)).toEqual([5, 55]);
  await t.journal.close();
});

it('moves the time to the stopping point once, and never counts it twice', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  await t.journal.playTime.start(id);
  t.wait(42);
  expect(await t.journal.playTime.sittingMinutes(id)).toBe(42);
  const session = { ...stop, id: 's', gameId: id, playedAt: t.now(), minutes: 40, ends: true };
  await t.journal.sessions.add(session);
  expect(await t.read(id)).toEqual([0, 40]);
  expect(await t.journal.playTime.running()).toBeNull();
  await t.journal.sessions.edit('s', { ...stop, playedAt: t.now(), minutes: 50 });
  expect(await t.read(id)).toEqual([0, 50]);
  await t.journal.sessions.remove('s');
  expect(await t.read(id)).toEqual([0, 0]);
  await t.journal.sessions.restore('s');
  // Without minutes on it, the time stays in the total.
  await t.journal.playTime.start(id);
  t.wait(7);
  await t.journal.sessions.add({ ...session, id: 's2', minutes: null });
  expect(await t.read(id)).toEqual([0, 57]);
  await t.journal.close();
});

it('keeps goals as to-dos, and offers what is left of them next time', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  const other = await t.journal.games.add({ title: 'Tidewatch' });
  const mine = await t.journal.entries.add({ gameId: id, kind: 'todo', text: 'Light the lanterns' });
  const theirs = await t.journal.entries.add({ gameId: other.id, kind: 'todo', text: 'Sail' });
  await t.journal.playTime.start(id, { picked: [mine.id, theirs.id], added: ['Find the ferryman'] });
  const goals = async () => goalsOf(await t.journal.entries.list(id)).map((goal) => goal.id);
  const goalIds = await goals();
  expect(goalIds).toHaveLength(2);
  expect(goalIds[0]).toBe(mine.id);
  expect((await t.journal.entries.find(goalIds[1]))?.text).toBe('Find the ferryman');
  await t.journal.entries.setDone(mine.id, true);
  t.wait(30);
  await t.journal.sessions.add({ ...stop, id: 's', gameId: id, playedAt: t.now(), minutes: 30, ends: true });
  const [session] = await t.journal.sessions.list(id);
  expect([...session.goalIds].sort()).toEqual([...goalIds].sort());
  // The one that is done is no goal any more, and the other stays one without a session.
  expect(await goals()).toEqual([goalIds[1]]);
  expect(goalsOf(await t.journal.entries.list(id), mine.createdAt).map((goal) => goal.id)).toEqual(goalIds);

  // Nothing that is erased for good leaves a goal or a session behind.
  await t.journal.entries.remove(mine.id);
  await t.journal.trash.erase('entry', mine.id);
  expect(await goals()).toEqual([goalIds[1]]);
  await t.journal.sessions.remove('s');
  await t.journal.trash.erase('session', 's');
  await t.journal.games.remove(id);
  await t.journal.trash.erase('game', id);
  expect(JSON.parse(await t.journal.backup.create()).tables).toMatchObject({
    sittings: [],
    sitting_goals: [],
    plays: [],
  });
  await t.journal.close();
});

it('keeps a goal that became a note out of the goals, until Undo brings it back', async () => {
  const t = await atNoon();
  const { entries, sessions, playTime, drafts } = t.journal;
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  await drafts.set('goals/x', { typed: 'Ring the bell' });
  await playTime.start(id, { picked: [], added: ['Ring the bell'] }, 'goals/x');
  // Taken away with the save, or a closed app would add it a second time.
  expect(await drafts.get('goals/x')).toBeNull();
  const [bell] = await entries.list(id);
  await entries.file(bell.id, { kind: 'note', discoveryType: null, tabId: null });
  expect(goalsOf(await entries.list(id))).toEqual([]);
  t.wait(30);
  await sessions.add({ ...stop, id: 's', gameId: id, playedAt: t.now(), minutes: 30, ends: true });
  expect((await sessions.list(id))[0].goalIds).toEqual([]);
  await entries.file(bell.id, { kind: 'todo', discoveryType: null, tabId: null });
  expect(goalsOf(await entries.list(id)).map((goal) => goal.id)).toEqual([bell.id]);
  await t.journal.close();
});

it('picks goals up where they were left, with what changed since', () => {
  const saved = { picked: ['old', 'mine'], added: [], typed: 'Ring', known: ['old', 'gone'] };
  expect(mergeGoalChanges(saved, ['old', 'new']).picked).toEqual(['old', 'mine', 'new']);
  // One that was unticked stays so, and one that is no goal any more isn't made one again.
  expect(mergeGoalChanges({ ...saved, picked: ['gone'] }, ['old']).picked).toEqual([]);
});

it('keeps an open session and its goals through a backup', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  await t.journal.playTime.start(id, { picked: [], added: ['Find the ferryman'] });
  t.wait(10);
  await t.journal.playTime.pause(id);
  const before = await t.journal.playTime.find(id);
  const file = await t.journal.backup.create();
  await t.journal.playTime.end(id);
  await t.journal.backup.restore(file);
  expect(await t.journal.playTime.find(id)).toEqual(before);
  await t.journal.close();
});

it('leaves the session open when a note is written along the way', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  await t.journal.playTime.start(id);
  t.wait(12);
  await t.journal.sessions.add({ ...stop, id: 's', gameId: id, playedAt: t.now(), minutes: null });
  t.wait(3);
  expect(await t.read(id)).toEqual([15, 15]);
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
  expect(await t.journal.playTime.openGames()).toEqual([b.id, a.id]);
  await t.journal.games.remove(b.id);
  expect(await t.journal.playTime.running()).toBeNull();
  expect(await t.journal.playTime.start(a.id)).toEqual({ started: true, paused: null });
  await t.journal.close();
});

it('puts the game that was played or started last first, also when older sessions never ended', async () => {
  const t = await atNoon();
  const add = async (title: string) => (await t.journal.games.add({ title })).id;
  const [old, second, fresh] = [await add('Old'), await add('Second'), await add('Fresh')];
  let picked: NowPicked | null = null;
  const first = async () => {
    const running = await t.journal.playTime.running();
    const open = await t.journal.playTime.openGames();
    return nowPlaying(await t.journal.games.list(), running?.gameId, open, picked).map(({ title }) => title);
  };
  for (const id of [old, second]) {
    t.wait(5);
    await t.journal.playTime.start(id);
    t.wait(5);
    await t.journal.playTime.pause(id);
  }
  expect(await first()).toEqual(['Second', 'Old']);
  t.wait(5);
  await t.journal.games.setStatus(fresh, { playState: 'playing' });
  expect(await first()).toEqual(['Fresh', 'Second', 'Old']);
  // Changing something else about a game doesn't bring it forward.
  t.wait(5);
  await t.journal.games.setStatus(old, { favorite: true });
  expect(await first()).toEqual(['Fresh', 'Second', 'Old']);
  await t.journal.playTime.start(old);
  expect(await first()).toEqual(['Old', 'Fresh', 'Second']);

  // Switch game puts one in front, until a session starts on another.
  await t.journal.playTime.pause(old);
  t.wait(5);
  picked = { id: second, at: t.now() };
  expect(await first()).toEqual(['Second', 'Old', 'Fresh']);
  t.wait(5);
  await t.journal.playTime.start(fresh);
  expect(await first()).toEqual(['Fresh', 'Old', 'Second']);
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

it('moves a session by a few minutes, running or paused, and never below nothing', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  const { playTime } = t.journal;
  await playTime.moveSitting(id, 5);
  expect(await t.read(id)).toEqual([0, 0]);
  await playTime.start(id);
  t.wait(10);
  await playTime.pause(id);
  t.wait(30);
  await playTime.start(id);
  t.wait(3);
  await playTime.moveSitting(id, 5);
  expect(await t.read(id)).toEqual([18, 18]);
  // More than this stretch has, so the rest comes off the one before the break.
  await playTime.moveSitting(id, -10);
  t.wait(1);
  expect(await t.read(id)).toEqual([9, 9]);
  expect(await playTime.running()).toMatchObject({ gameId: id });
  await playTime.pause(id);
  await playTime.moveSitting(id, -60);
  expect(await t.read(id)).toEqual([0, 0]);
  await playTime.moveSitting(id, 1);
  expect(await t.read(id)).toEqual([1, 1]);
  await t.journal.close();
});

it('never shows negative time when the clock was turned back', () => {
  const startedAt = '2026-01-01T12:00:00.000Z';
  const plays = [{ id: 'a', startedAt, endedAt: null, confirmedAt: null, sittingId: 's' }];
  const time = { plays, otherMinutes: 0, sitting: { id: 's', startedAt: '2026-01-01T12:00:00.000Z' } };
  expect(sittingLength(time, Date.UTC(2026, 0, 1, 11))).toBe(0);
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

it('keeps a picture on the spine, and cuts it from the new cover when it came from the old one', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  const spine = async () => (await t.journal.games.find(id))!.spine;
  await t.journal.games.setPhoto(id, 'cover', photo('YQ=='));
  expect(await spine()).toBeNull();
  const cover = async () => photoIdOf((await t.journal.games.find(id))!.cover)!;
  await t.journal.games.setPictures(id, { spine: photoCode(await cover(), { x: 0, y: 0, zoom: 3 }) });
  const before = picturesOf((await t.journal.games.find(id))!);
  await t.journal.games.setPhoto(id, 'cover', photo('Yg=='));
  expect(await spine()).toBe(photoCode(await cover()));
  await t.journal.games.setPictures(id, before);
  expect(await spine()).toBe(before.spine);
  await t.journal.games.setPictures(id, { cover: 'castle.light' });
  expect(await spine()).toBeNull();

  await t.journal.games.setPhoto(id, 'spine', photo('Yw=='));
  const own = await spine();
  await t.journal.games.setPhoto(id, 'cover', photo('ZA=='));
  await t.restart();
  expect(await spine()).toBe(own);
  expect(await t.journal.games.findPhoto(photoIdOf(own)!)).toEqual(photo('Yw=='));
  expect((await t.journal.photos.stored()).pictures.map(({ use }) => use).sort()).toEqual(['cover', 'spine']);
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

it('shows a square cover whole, unless the player filled the frame', () => {
  const frame = { width: 56, height: 75 };
  const whole = (width: number, height: number, code = photoCode('p')) =>
    showsWhole({ width, height }, frame, cropOf(code), fittingOf(code));
  expect(whole(500, 500)).toBe(true);
  expect(whole(700, 500)).toBe(true);
  // DVD cases and lookup covers are close enough to fill it.
  expect(whole(600, 840)).toBe(false);
  expect(whole(600, 800)).toBe(false);
  // Moved before this existed.
  expect(whole(500, 500, 'photo:p@0.2,0.5,1')).toBe(false);

  const middle = { x: 0.5, y: 0.5, zoom: 1 };
  expect(whole(500, 500, photoCode('p', middle, 'fill'))).toBe(false);
  const fit = photoCode('p', middle, 'fit');
  expect(whole(600, 800, fit)).toBe(true);
  expect(photoIdOf(fit)).toBe('p');
  expect(cropOf(fit)).toEqual(middle);
});

it('opens and ends a session without a clock when the timer is off, and keeps the time there is', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  const { id: other } = await t.journal.games.add({ title: 'Tidewatch' });
  await t.journal.playTime.start(id);
  t.wait(30);
  // Turning it off stops the clock and leaves the session open.
  expect(await t.journal.playTime.setTimed(false)).toBeNull();
  t.wait(30);
  expect(await t.journal.playTime.running()).toBeNull();
  expect(await t.read(id)).toEqual([30, 30]);
  expect(await t.journal.playTime.openGames()).toEqual([id]);
  await t.journal.playTime.end(id);

  t.wait(5);
  const goals = { picked: [], added: ['Find the pier'] };
  expect(await t.journal.playTime.start(other, goals)).toEqual({ started: true, paused: null });
  t.wait(45);
  expect(await t.journal.playTime.running()).toBeNull();
  expect(await t.read(other)).toEqual([0, 0]);
  expect(goalsOf(await t.journal.entries.list(other))).toHaveLength(1);
  const games = await t.journal.games.list();
  const started = games.find((game) => game.id === other)!;
  expect(started.playState).toBe('playing');
  expect(started.lastPlayedAt).not.toBeNull();
  expect(nowPlaying(games, undefined, await t.journal.playTime.openGames())[0].id).toBe(other);
  expect(await t.journal.playTime.sittingMinutes(other)).toBeNull();

  // On again in the middle of one, it counts from there.
  await t.journal.playTime.setTimed(true);
  await t.journal.playTime.start(other);
  t.wait(10);
  expect(await t.read(other)).toEqual([10, 10]);
  await t.journal.close();
});

it('asks about a timer left on for hours before it can be turned off', async () => {
  const t = await atNoon();
  const { id } = await t.journal.games.add({ title: 'Lantern Hollow' });
  await t.journal.playTime.start(id);
  t.wait(9 * 60);
  expect(await t.journal.playTime.setTimed(false)).toEqual({ gameId: id, title: 'Lantern Hollow' });
  expect(await t.journal.settings.get('timer')).toBeNull();
  expect(await t.journal.playTime.running()).not.toBeNull();
  await t.journal.close();
});
