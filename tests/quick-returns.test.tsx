import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { toAsked } from '@/domain/app/asked-outside';
import { tryOuts, writeTryOuts } from '@/domain/app/try-out';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
/** What Siri left for the app, and who wants to know. */
const mockSiri = { left: null as object | null, tell: () => undefined as void };
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
jest.mock('expo', () => ({
  ...jest.requireActual<object>('expo'),
  requireOptionalNativeModule: (name: string) =>
    name === 'AppShortcuts'
      ? {
          take: () => {
            const { left } = mockSiri;
            mockSiri.left = null;
            return left;
          },
          addListener: (_: string, run: () => void) => {
            mockSiri.tell = run;
            return { remove: () => undefined };
          },
        }
      : jest.requireActual<typeof import('expo')>('expo').requireOptionalNativeModule(name),
}));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));
const open = (prefix = 'id') => openJournal(openNodeDriver(path()), fakeTools(prefix));
const leave = () => act(async () => screen.unmount());
const ask = (what: string) =>
  act(async () => {
    mockSiri.left = { what, at: Date.now() };
    mockSiri.tell();
  });

const session = (journal: Journal, gameId: string, id: string, playedAt: string, words: object) =>
  journal.sessions.add({
    id,
    gameId,
    place: null,
    doing: null,
    nextStep: null,
    accomplished: null,
    notes: null,
    minutes: 20,
    playedAt,
    ...words,
  });

/** What is on the page, from top to bottom. */
const textsOf = (node: unknown): string[] => {
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(textsOf);
  return node && typeof node === 'object' ? textsOf((node as { children?: unknown }).children) : [];
};

it('puts the next step on top of the recap and leaves out sessions without a word', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await session(journal, id, 'one', '2026-01-01T20:00:00.000Z', { notes: 'Crossed the marsh' });
  await session(journal, id, 'two', '2026-01-02T20:00:00.000Z', {});
  await session(journal, id, 'three', '2026-01-03T20:00:00.000Z', {
    notes: 'Found a door',
    nextStep: 'Look for its key',
  });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/recap` });
  await screen.findByText('Look for its key');
  const words = textsOf(app.toJSON());
  expect(words.indexOf('Look for its key')).toBeLessThan(words.indexOf('Found a door'));
  expect(screen.getByText('Crossed the marsh')).toBeTruthy();
  expect(screen.queryByText('Played, no note')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '1 without a note, in the timeline' }));
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/timeline`));
  await leave();
});

it('says why Save can’t be used yet, and stops saying it once it can', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${id}/person-form` });
  const save = await screen.findByRole('button', { name: 'Save' });
  expect(save).toBeDisabled();
  expect(save.props.accessibilityHint).toBe('Give the character a name first.');
  expect(screen.getByText('Give the character a name first.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('What you call them'), 'Mara');
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  expect(screen.queryByText('Give the character a name first.')).toBeNull();
  await leave();
});

it('starts, pauses and ends the session of the game being played when Siri asks', async () => {
  let journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(id, { playState: 'playing' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findAllByText('Tidewatch');

  await ask('pause');
  expect(await screen.findByText('No timer is on')).toBeTruthy();
  await ask('end');
  expect(await screen.findByText('No session is open')).toBeTruthy();
  await ask('start');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  expect(await screen.findByRole('button', { name: /Pause the session of Tidewatch/ })).toBeTruthy();
  await ask('pause');
  expect(await screen.findByRole('button', { name: /Resume the session of Tidewatch/ })).toBeTruthy();
  await ask('end');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/stop`));
  await ask('recap');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/listen`));
  await ask('note');
  await waitFor(() => expect(app.getPathname()).toBe('/memo'));
  await leave();
  journal = await open('after');
  expect(await journal.playTime.running()).toBeNull();
  await journal.close();
});

it('forgets what Siri asked for long ago, and what it doesn’t know', () => {
  expect(toAsked({ what: 'start', at: 1_000 }, 61_000)).toEqual({ what: 'start', at: 1_000 });
  expect(toAsked({ what: 'start', at: 1_000 }, 200_000)).toBeNull();
  expect(toAsked({ what: 'toString', at: 1_000 }, 1_000)).toBeNull();
  expect(toAsked(null, 1_000)).toBeNull();
});

it('makes one message of all answers, with what doesn’t work first', () => {
  const ids = tryOuts.flatMap(({ things }) => things.map(({ id }) => id));
  expect(new Set(ids).size).toBe(ids.length);
  const facts = { app: 'Press Pause', version: '1.0.0', build: '230', phone: 'iPhone', system: 'iOS 27' };
  const text = writeTryOuts(
    {
      restore: { works: true, build: '219' },
      folder: { works: false, note: ' Nothing came ', build: '230' },
    },
    facts,
  );
  expect(text).toBe(
    [
      'Press Pause 1.0.0 (230), iPhone, iOS 27',
      "Doesn't work\n- A backup that saves itself: Nothing came",
      'Works\n- Restore from Files (tried in build 219)',
      `Not tried: ${ids.length - 2}`,
    ].join('\n\n'),
  );
});
