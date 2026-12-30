import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { existsSync, readdirSync } from 'node:fs';

import type { BoxLooks } from '@/components/bookcase/box';
import { IntoConsole } from '@/components/bookcase/into-console';
import { packagingOf } from '@/components/bookcase/packaging';
import { Stand } from '@/components/bookcase/stand';
import { boxSize } from '@/domain/shelves/bookcase';
import { burnPaths, consoleArtOf, consolePaths, flyerPaths } from '@/domain/shelves/console-art';
import { artIdOf, consoleJoke } from '@/domain/shelves/console-names';
import { intoAt, intoMs, planInto } from '@/domain/shelves/into-console';
import { pathsOf } from '@/domain/basics/pixels';
import { platformGroups } from '@/domain/games/platform';
import { layStand, monitorOf, pieceOf, wirePaths } from '@/domain/shelves/stand';

jest.mock('@/state/preferences', () => ({ useCaseSound: () => 'soft' }));

const ids = readdirSync('assets/consoles').map((file) => file.replace('.json', '').replace('-', ' '));
const all = ids.map((id) => consoleArtOf(id === 'pc' ? 'PC' : id, true)!);

/** Drawn, but without a joke name on their boxes. */
const nameless = ['any', 'fds'];

test('every system with a joke has a console, and each drawing is whole', () => {
  expect(ids).toHaveLength(35);
  for (const [index, art] of all.entries()) {
    expect([ids[index], art?.system]).toEqual([ids[index], ids[index]]);
    if (!nameless.includes(art.system)) expect(consoleJoke(art.system, false)).not.toBeNull();
    const [wide, high] = [art.picture[0].length, art.picture.length];
    expect(wide).toBeLessThanOrEqual(64);
    expect(high).toBeLessThanOrEqual(44);
    for (const picture of [art.picture, art.open ?? art.picture, art.then?.under ?? art.picture]) {
      expect(new Set(picture.map((row) => row.length))).toEqual(new Set([wide]));
      expect(
        picture
          .join('')
          .replaceAll('.', '')
          .split('')
          .every((dot) => dot in art.colors),
      ).toBe(true);
    }
    for (const { x, y, w, h } of [
      art.goes,
      ...art.lights,
      ...(art.switch ? [art.switch] : []),
      ...(art.then ? [art.then] : []),
    ])
      expect([art.system, x >= 0 && y >= 0 && x + w <= wide && y + h <= high]).toEqual([art.system, true]);
    // It says that it is on.
    expect(consolePaths(art, { isOn: true })).not.toEqual(consolePaths(art, { isOn: false }));
    if (art.goes.how === 'lid') expect(art.open).toBeDefined();
  }
  expect(burnPaths(consoleArtOf('PlayStation 2', true)!, 0).length).toBeGreaterThan(0);
});

test('a system finds its console, and the switch takes all of them away', () => {
  expect(consoleArtOf('Sega Mega Drive', true)?.system).toBe('gen');
  expect(consoleArtOf('New Nintendo 3DS', true)?.system).toBe('3ds');
  expect(consoleArtOf(null, true)?.system).toBe('pc');
  expect(artIdOf(' ')).toBe('pc');
  expect(consoleArtOf('Family Computer Disk System', true)?.system).toBe('fds');
  expect(consoleArtOf('PlayStation VR2', true)?.system).toBe('ps5');
  expect(consoleArtOf('PlayStation', false)).toBeNull();
  expect(consoleArtOf('Zeemote', false)).toBeNull();
  expect(existsSync('assets/consoles/wii-u.json')).toBe(true);
});

test('no system in the list, or typed by the player, leaves the monitor alone', () => {
  for (const name of [...Object.values(platformGroups).flat(), 'Zeemote', 'constructor'])
    expect([name, consoleArtOf(name, true)]).not.toEqual([name, null]);
  // What goes in is what comes out of the box, and asking again gives the same one, so nothing is drawn again.
  expect(consoleArtOf('Zeemote', true)?.game.what).toBe('disc');
  expect(consoleArtOf('Atari 2600', true)?.game.what).toBe('cartridge');
  expect(consoleArtOf('Commodore 64', true)?.game.what).toBe('floppy');
  expect(consoleArtOf('Zeemote', true)).toBe(consoleArtOf('constructor', true));
});

test('the cat sleeps on its console until that is on, and then flies away', async () => {
  const art = consoleArtOf('PlayStation 4', true)!;
  expect(consolePaths(art, { isOn: true, isAfter: true })).not.toEqual(consolePaths(art, { isOn: true }));
  expect(flyerPaths(art)).toHaveLength(2);
  const stand = {
    layout: layStand(90, art, 1),
    art,
    title: 'Lantern',
    picture: null,
    plate: 'Today',
    onPlay: jest.fn(),
    onPick: jest.fn(),
  };
  const cat = () => screen.queryByTestId('fly-away', { includeHiddenElements: true });
  jest.useFakeTimers();
  const { rerender } = await render(<Stand {...stand} isIn isOn={false} />);
  await act(async () => jest.advanceTimersByTime(1000));
  expect(cat()).toBeNull();
  await rerender(<Stand {...stand} isIn isOn />);
  const { ms, frames, flies } = art.then!;
  await act(async () => jest.advanceTimersByTime(flies!.from * ms + 5));
  expect(cat()).not.toBeNull();
  // It is gone before the game opens.
  for (const _ of frames) await act(async () => jest.advanceTimersByTime(ms));
  expect(cat()).toBeNull();
  jest.useRealTimers();
});

test('dots of one color become few blocks that cover the same place', () => {
  const [a, b] = ['#111111', '#222222'];
  expect(
    pathsOf([
      [a, a, null],
      [a, a, b],
    ]),
  ).toEqual([
    [a, 'M0 0h2v2h-2z'],
    [b, 'M2 1h1v1h-1z'],
  ]);
});

test('the stand fits the room, and the monitor stays where it is for every console', () => {
  const pixel = 1 / 3;
  const wide = layStand(90, all[0], pixel);
  expect(wide.dot).toBe(2);
  for (const art of [...all, null]) {
    const stand = layStand(90, art, pixel, 366);
    expect(stand.width).toBeLessThanOrEqual(366);
    expect(stand.monitorX).toBe(wide.monitorX);
    expect(stand.consoleX + stand.consoleWidth).toBeLessThanOrEqual(stand.monitorX);
    if (art) {
      expect(wirePaths(stand).paths.length).toBeGreaterThan(2);
      const piece = pieceOf(art, stand.dot, 90);
      expect(piece.stick).toBeLessThanOrEqual(piece.height);
    }
  }
  expect(layStand(90, all[0], pixel, 290).width).toBeLessThanOrEqual(290);
  expect(monitorOf(true)).not.toEqual(monitorOf(false));
});

const size = boxSize(90);
const start = { x: 20, y: 300, width: 90, height: 120 };
const machine = { x: 130, y: 330, width: 120, height: 88 };

test('every game starts at its box and ends in its console', () => {
  for (const art of all) {
    const plan = planInto(art, { start, size, console: machine, caseWidth: 90, top: 50, isOpen: false });
    expect(plan.box.y).toBeGreaterThanOrEqual(50);
    const first = intoAt(plan, 0);
    expect(plan.box.x + plan.box.width / 2 + first.box.x).toBeCloseTo(65);
    expect(first.box.scale * plan.box.width).toBeCloseTo(90);
    expect(first.thing.opacity).toBe(0);
    const last = intoAt(plan, intoMs);
    expect([last.box.opacity, last.box.lid, last.dim]).toEqual([0, 158, 0]);
    const middle = plan.box.y + plan.box.height / 2 + last.thing.y;
    if (art.goes.how === 'slot') {
      // As much of it is left in sight as the stand then shows.
      const { height, stick } = pieceOf(art, machine.width / art.picture[0].length, 90);
      expect(plan.cut! - (middle - height / 2)).toBeCloseTo(stick);
    } else expect(last.thing.opacity).toBe(0);
  }
});

const looks: BoxLooks = {
  id: 'a',
  title: 'Lantern',
  facts: ['N64', '1999'],
  colors: ['#101820', '#c0432f', '#f3eee1', '#1b2430'],
  rim: '#000000',
  picture: null,
  ...packagingOf({ title: 'Lantern', platform: 'Nintendo 64', releaseYear: 1999 }, true),
};

test('the box opens and the game goes in once, whatever is tapped after that', async () => {
  const art = consoleArtOf('Nintendo 64', true)!;
  const [onIn, onLidUp] = [jest.fn(), jest.fn()];
  const into = (
    <IntoConsole
      art={art}
      looks={looks}
      size={size}
      caseWidth={90}
      start={start}
      console={machine}
      onLidUp={onLidUp}
      onIn={onIn}
    />
  );
  await render(into);
  await act(async () => undefined);
  const cover = screen.getByTestId('into-console', { includeHiddenElements: true });
  await fireEvent(cover, 'pressIn');
  await fireEvent(cover, 'pressIn');
  expect(onLidUp).toHaveBeenCalledTimes(1);
  expect(onIn.mock.calls).toEqual([[false]]);
});

test('the stand is one button, and asks for a game without one', async () => {
  const art = consoleArtOf('Game Boy Color', true)!;
  const [onPlay, onPick] = [jest.fn(), jest.fn()];
  const stand = {
    layout: layStand(90, art, 1),
    art,
    picture: null,
    isIn: true,
    isOn: true,
    plate: '3d ago',
    onPlay,
    onPick,
  };
  const { rerender } = await render(<Stand {...stand} title="Lantern" />);
  expect(screen.getAllByRole('button')).toHaveLength(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Play Lantern' }));
  expect(onPlay).toHaveBeenCalledTimes(1);
  expect(screen.getByText('3d ago')).toBeOnTheScreen();
  await rerender(<Stand {...stand} title={null} isIn={false} isOn={false} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Pick a game to play' }));
  expect(onPick).toHaveBeenCalledTimes(1);
});
