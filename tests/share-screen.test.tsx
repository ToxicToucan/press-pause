import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { toHtml, toMarkdownFile, type SharedDocument } from '@/domain/writing/document';
import { shareDocument } from '@/state/files/share-document';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
const mockCopy = jest.fn(async (_: string) => true);
jest.mock('@/storage/expo-driver', () => ({
  openExpoDriver: () => mockOpen(),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('@/state/files/share-document', () => ({
  shareDocument: jest.fn(async () => undefined),
}));

jest.mock('expo-clipboard', () => ({ setStringAsync: (text: string) => mockCopy(text) }));

const share = jest.mocked(shareDocument);
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);

beforeEach(() => {
  jest.clearAllMocks();
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
});

async function start(fill: (journal: Journal, gameId: string) => Promise<string>) {
  const journal = await openJournal(openNodeDriver(path()), fakeTools('id'));
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const url = await fill(journal, id);
  await journal.close();
  return renderRouter('./src/app', { initialUrl: url });
}

const written = (call = 0) => toMarkdownFile(share.mock.calls[call][0] as SharedDocument);

it('shares a note as each kind of file, and offers to try again', async () => {
  const app = await start(async (journal, gameId) => {
    const { id } = await journal.entries.add({
      gameId,
      kind: 'note',
      text: 'The **bell** rings',
    });
    return `/game/${gameId}/read?entry=${id}`;
  });
  for (const kind of ['PDF', 'Text (TXT)', 'Markdown (MD)']) {
    await press('Share');
    await press(kind);
  }
  await waitFor(() => expect(share.mock.calls.map(([, kind]) => kind)).toEqual(['pdf', 'txt', 'md']));
  expect(written()).toBe('The **bell** rings\n');
  share.mockRejectedValueOnce(new Error('full'));
  await press('Share');
  await press('PDF');
  await press('Try again');
  await waitFor(() => expect(share).toHaveBeenCalledTimes(5));
  await act(async () => app.unmount());
});

it('copies the words without their signs, and says so', async () => {
  const app = await start(async (journal, gameId) => {
    const { id } = await journal.entries.add({ gameId, kind: 'note', text: 'The **bell** rings' });
    return `/game/${gameId}/read?entry=${id}`;
  });
  mockCopy.mockResolvedValueOnce(false);
  await press('Share');
  await press('Copy the words');
  await press('Try again');
  await screen.findByText(/^Copied/);
  expect(mockCopy).toHaveBeenLastCalledWith('The bell rings');
  expect(share).not.toHaveBeenCalled();
  await act(async () => app.unmount());
});

it('leaves hidden parts out of the file, also while they show', async () => {
  const app = await start(async (journal, gameId) => {
    const { id } = await journal.entries.add({
      gameId,
      kind: 'note',
      text: 'The old king',
      details: 'He was the ferryman',
    });
    await journal.hidden.set(gameId, 'entry', id, {
      parts: ['details'],
      label: null,
    });
    return `/game/${gameId}/read?entry=${id}`;
  });
  await press('Show once');
  expect(await screen.findByText('He was the ferryman')).toBeTruthy();
  await press('Share');
  expect(await screen.findByText('What you hid stays out of the file.')).toBeTruthy();
  await press('PDF');
  await waitFor(() => expect(share).toHaveBeenCalled());
  expect(written()).toBe('The old king\n');
  await act(async () => app.unmount());
});

it.each([false, true])('puts a drawing in the PDF, unless it is hidden: %s', async (isHidden) => {
  const app = await start(async (journal, gameId) => {
    const { id, entryId } = await journal.sketches.start(
      { gameId, entryId: null },
      { paper: 'dots', strokes: [{ ink: 'red', width: 4, points: [0, 0, 90, 40] }] },
    );
    await journal.sketches.finish(id, { name: 'Mill door', isNew: true, isOwnNote: true });
    if (isHidden) await journal.hidden.set(gameId, 'entry', entryId, { parts: ['drawings'], label: null });
    return `/game/${gameId}/read?entry=${entryId}`;
  });
  await press('Share');
  expect(Boolean(screen.queryByText('Drawings only come along in a PDF.'))).toBe(!isHidden);
  await press('PDF');
  await waitFor(() => expect(share).toHaveBeenCalled());
  const page = toHtml(share.mock.calls[0][0] as SharedDocument);
  expect(page.includes('<path d="M0 0L90 40"')).toBe(!isHidden);
  await act(async () => app.unmount());
});

it('offers no file of a note whose words are hidden', async () => {
  const app = await start(async (journal, gameId) => {
    const { id } = await journal.entries.add({
      gameId,
      kind: 'note',
      text: 'The old king',
    });
    await journal.hidden.set(gameId, 'entry', id, {
      parts: ['text'],
      label: 'Later',
    });
    return `/game/${gameId}/read?entry=${id}`;
  });
  await press('Share');
  expect(await screen.findByText(/^This is hidden, so it stays in the app/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'PDF' })).toBeNull();
  await act(async () => app.unmount());
});

it('shares all notes of a game, and a page of Notepad mode', async () => {
  const app = await start(async (journal, gameId) => {
    await journal.entries.add({ gameId, kind: 'note', text: 'The bell rings' });
    await journal.games.setNotes(gameId, 'Bring the lamp');
    return `/game/${gameId}`;
  });
  await press('More for Tidewatch');
  await press('Share');
  await press('Share notes');
  await press('PDF');
  await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
  expect(share.mock.calls[0][0].name).toBe('Tidewatch');
  expect(written()).toMatch(/^# Tidewatch\n[^]*Bring the lamp[^]*The bell rings/);

  await press(/^Notepad mode/);
  await press('More for this page');
  await press('Share');
  await press('Markdown (MD)');
  await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
  expect(written(1)).toBe('# Tidewatch\n\nBring the lamp\n');
  await act(async () => app.unmount());
});
