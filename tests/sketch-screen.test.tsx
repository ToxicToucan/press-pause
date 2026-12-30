import { act, fireEvent, renderHook, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { AppState, type AppStateStatus } from 'react-native';

import { useHand } from '@/components/sketch/use-hand';
import type { PencilTouch } from '@/components/sketch/pencil-view';
import { blankEntry } from '@/domain/journal/entry';
import { normalView } from '@/domain/sketch/view';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const touch = (...at: [number, number][]) => ({
  nativeEvent: { touches: at.map(([pageX, pageY]) => ({ pageX, pageY })) },
});

async function layOut() {
  const sheet = await screen.findByTestId('sheet');
  await fireEvent(sheet.parent!, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 400 } },
  });
  return sheet;
}
async function drag(...at: [number, number][]) {
  const sheet = await screen.findByTestId('sheet');
  await fireEvent(sheet, 'responderGrant', touch(at[0]));
  for (const spot of at.slice(1)) await fireEvent(sheet, 'responderMove', touch(spot));
  await fireEvent(sheet, 'responderRelease', touch());
}

it('draws from the button beside + Note, and leaves a note with the drawing and a name', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=journal` });
  await press('New drawing');
  expect(app.getPathname()).toBe(`/game/${gameId}/draw`);
  const sheet = await layOut();
  await drag([10, 10], [60, 60], [120, 20]);
  await fireEvent.press(await screen.findByRole('radio', { name: 'Red' }));
  await drag([10, 200], [200, 210]);
  expect(await screen.findByLabelText('Drawing with 2 lines')).toBeTruthy();

  await press('Undo');
  expect(await screen.findByLabelText('Drawing with 1 line')).toBeTruthy();
  await press('Redo');

  // Two fingers move the sheet, and the line the first one began is not kept.
  await fireEvent(sheet, 'responderGrant', touch([100, 100]));
  await fireEvent(sheet, 'responderMove', touch([100, 100], [200, 100]));
  await fireEvent(sheet, 'responderMove', touch([500, 500], [600, 500]));
  await fireEvent(sheet, 'responderRelease', touch());
  expect(screen.getByLabelText('Drawing with 2 lines')).toBeTruthy();
  await press('Show all');

  await fireEvent.changeText(screen.getByLabelText('Name of the drawing'), 'Mill door');
  await press('Done');
  expect(app.getPathname()).toBe(`/game/${gameId}`);
  await press(/^Open the drawing/);
  await press('Done');
  await fireEvent.press((await screen.findAllByLabelText(/^Mill door/)).at(-1)!);
  expect(await screen.findByRole('button', { name: '+ Drawing' })).toBeTruthy();
  await act(async () => app.unmount());

  const after = await open();
  const [{ id }] = await after.sketches.list(gameId);
  const { sketch } = (await after.sketches.find(id))!;
  expect(sketch.strokes.map(({ ink }) => ink)).toEqual(['text', 'red']);
  expect((await after.entries.list(gameId)).map(({ text }) => text)).toEqual(['Mill door']);
  await after.close();
});

it('keeps the name when iOS closes the app behind another one', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const listen = jest.spyOn(AppState, 'addEventListener');
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=journal` });
  await press('New drawing');
  await layOut();
  await drag([10, 10], [90, 60]);
  await fireEvent.changeText(screen.getByLabelText('Name of the drawing'), 'Mill d');
  await act(async () =>
    listen.mock.calls.forEach(([, listener]) => (listener as (to: AppStateStatus) => void)('background')),
  );
  const names = async () => (await journal.entries.list(gameId)).map(({ text }) => text);
  await waitFor(async () => expect(await names()).toEqual(['Mill d']));
  // Back in the app, it goes on where it was.
  await fireEvent.changeText(screen.getByLabelText('Name of the drawing'), 'Mill door');
  await press('Done');
  await waitFor(async () => expect(await names()).toEqual(['Mill door']));
  await act(async () => app.unmount());
  await journal.close();
});

it('draws straight lines with Line, and remembers that tool', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/draw` });
  await layOut();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Line' }));
  // It wanders and turns back, and only where it began and ended counts.
  await drag([10, 10], [60, 90], [300, 200], [110, 60]);
  await press('Done');
  await act(async () => app.unmount());
  const after = await open();
  const [{ id }] = await after.sketches.list(gameId);
  expect((await after.sketches.find(id))!.sketch.strokes).toMatchObject([{ points: [10, 10, 110, 60] }]);
  expect(JSON.parse((await after.settings.get('pen'))!).pen.tool).toBe('line');
  await after.close();
});

it('leaves nothing when nothing was drawn, and deletes a drawing with Undo', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const { id: entryId } = await journal.entries.add({ ...blankEntry, gameId, kind: 'note', text: 'Pipes' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/draw?entry=${entryId}` });
  expect(await screen.findByText('Pipes')).toBeTruthy();
  await layOut();
  await drag([10, 10], [90, 60]);
  await fireEvent.press(await screen.findByRole('radio', { name: 'Erase' }));
  await press('Erase all');
  expect(await screen.findByLabelText('Empty drawing')).toBeTruthy();
  await press('Undo');
  await press('Drawing options');
  await press('Delete drawing');
  await press('Undo');
  await act(async () => app.unmount());
  const after = await open();
  expect(await after.sketches.reveal(entryId)).toHaveLength(1);
  await after.close();

  const again = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/draw` });
  await layOut();
  await press('Done');
  await act(async () => again.unmount());
  const last = await open();
  expect(await last.entries.list(gameId)).toHaveLength(1);
  await last.close();
});

it('lets a pencil draw while the hand rests, and only moves with fingers from then on', async () => {
  const done: string[] = [];
  const tip = {
    begin: ({ x, y }: { x: number; y: number }) => done.push(`begin ${x},${y}`),
    move: ({ x, y }: { x: number; y: number }) => done.push(`move ${x},${y}`),
    end: () => done.push('end'),
    drop: () => done.push('drop'),
  };
  const clock = jest.spyOn(Date, 'now').mockReturnValue(1000);
  let fingersDraw = true;
  const { result, rerender } = await renderHook(() =>
    useHand({
      view: normalView,
      onView: ({ x, y }) => done.push(`sheet ${x},${y}`),
      fingersDraw,
      corner: () => ({ x: 0, y: 50 }),
      tip,
      onPencil: () => {
        fingersDraw = false;
      },
    }),
  );
  const finger = (name: 'Grant' | 'Move' | 'Release', ...at: [number, number][]) =>
    act(() => result.current.touches[`onResponder${name}`](touch(...at) as never));
  const pencil = (phase: PencilTouch['phase'], ...points: number[]) =>
    act(() => result.current.followPencil({ nativeEvent: { phase, points } } as never));

  // The palm comes first and the tip after it, which is how a hand lands.
  await finger('Grant', [300, 350]);
  await pencil('down', 10, 20);
  await finger('Move', [301, 351], [10, 70]);
  await pencil('move', 11, 21, 12, 22);
  await pencil('up', 12, 22);
  await finger('Release');
  // The Pencil itself, a little late.
  await finger('Grant', [10, 70]);
  await finger('Release');
  expect(done).toEqual([
    'begin 300,300',
    'drop',
    'begin 10,20',
    'move 11,21',
    'move 12,22',
    'move 12,22',
    'end',
  ]);

  done.length = 0;
  clock.mockReturnValue(5000);
  await rerender({});
  await finger('Grant', [100, 100]);
  await finger('Move', [90, 100]);
  await finger('Release');
  expect(done).toEqual(['sheet 10,0']);
  clock.mockRestore();
});

it('draws from Quick add on what was written there, once a game is picked', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.games.setStatus(gameId, { playState: 'playing' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/inbox' });
  const draw = await screen.findByRole('button', { name: 'Add a drawing' });
  expect(draw).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Note'), 'Pipes under the mill');
  await fireEvent.press(await screen.findByRole('radio', { name: 'Lantern Hollow' }));
  await press('Add a drawing');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${gameId}/draw`));
  expect(await screen.findByText('Pipes under the mill')).toBeTruthy();
  await layOut();
  await drag([10, 10], [90, 60]);
  await press('Done');
  await act(async () => app.unmount());
  const after = await open();
  const [note] = await after.entries.list(gameId);
  expect(note.text).toBe('Pipes under the mill');
  expect(await after.sketches.reveal(note.id)).toHaveLength(1);
  await after.close();
});
