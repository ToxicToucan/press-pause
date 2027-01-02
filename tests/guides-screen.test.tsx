import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { ValidationError } from '@/domain/basics/errors';
import { redirectSystemPath } from '@/app/+native-intent';
import type { LinkDetails } from '@/domain/journal/link';
import { pdfAddressOf } from '@/domain/journal/link-address';
import { readingRoomFor } from '@/theme/layout';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
const mockPdf = `pdf:${'cd'.repeat(32)}`;
const mockDrop = jest.fn();
const mockFetch = jest.fn(async (..._asked: unknown[]): Promise<string | null> => mockPdf);
const mockSave = jest.fn(async (..._asked: unknown[]) => mockPdf);
jest.mock('@/state/files/guide-files', () => ({
  addPdf: async () => mockPdf,
  pickPdf: async () => ({ url: mockPdf, name: 'Lantern manual' }),
  fetchPdf: (...asked: unknown[]) => mockFetch(...asked),
  findPdf: async () => null,
  coverOfPdf: async () => null,
  sharePdf: jest.fn(),
  canSaveSites: true,
  saveSite: (...asked: unknown[]) => mockSave(...asked),
  dropPdfs: (...asked: unknown[]) => Promise.resolve(mockDrop(...asked)),
}));
const mockShared = { now: [] as object[] };
jest.mock('@/state/files/shared-pdfs', () => ({
  takePdf: (address: string) => address.endsWith('.pdf'),
  readPdfs: async () => mockShared.now,
  setPdfDone: jest.fn(),
}));
beforeEach(() => {
  mockShared.now = [];
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
});

let count = 0;
async function withJournal<T>(work: (journal: Journal) => Promise<T>): Promise<T> {
  const journal = await openJournal(openNodeDriver(path()), fakeTools(`t${++count}`));
  const result = await work(journal);
  await journal.close();
  return result;
}
const guide = (kind: 'manual' | 'guide', url: string, label: string): LinkDetails => ({
  kind,
  url,
  label,
  language: null,
  start: null,
});
const aGame = (...guides: LinkDetails[]) =>
  withJournal(async ({ games, links }) => {
    const { id } = await games.add({ title: 'Lantern Hollow' });
    const whole = { personId: null, placeId: null, entryId: null };
    for (const one of guides) await links.add(id, one, whole, false);
    return id;
  });
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const says = (what: object, url = 'https://guides.example.com/lantern') =>
  act(async () =>
    screen.getByTestId('website').props.onMessage({ nativeEvent: { data: JSON.stringify(what), url } }),
  );
const linksOf = (id: string) => withJournal((journal) => journal.links.list(id));

it('reads a guide in its window and on the whole page, and keeps the place', async () => {
  const id = await aGame(
    guide('manual', mockPdf, 'Lantern manual'),
    guide('guide', 'https://guides.example.com/lantern', 'Puzzles'),
    guide('guide', 'https://youtu.be/dQw4w9WgXcQ', 'All shells'),
  );
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  // The manual shows first, and nothing loads by itself.
  await screen.findByRole('button', { name: 'Full page, Lantern manual' });
  await press('More (2)');
  await press(/^Puzzles, Website/);
  expect(screen.queryByTestId('website')).toBeNull();
  await press('Read');
  const place = { in: 'site', url: 'https://x.example', mark: 5, nth: 0, within: 0.5, share: 0.4 };
  // Another site, such as an ad, isn't the guide.
  await says(place, 'https://ads.example.net/buy');
  await says(place);
  await press('Full page, Puzzles');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/guide`));
  const website = await screen.findByTestId('website');
  expect(website.props.injectedJavaScript).toContain('"share":0.4');
  expect(website.props.source).toEqual({ uri: 'https://guides.example.com/lantern' });
  expect(website.props.onShouldStartLoadWithRequest({ url: 'itms-apps://app' })).toBe(false);
  await says({ ...place, share: 0.6 });
  await press('Back');
  await screen.findByText(/60% down the page/);
  expect((await linksOf(id)).map((link) => link.place)).toEqual([
    null,
    { ...place, url: 'https://guides.example.com/lantern', share: 0.6 },
    null,
  ]);
  await act(async () => app.unmount());
});

it('opens the new address after the old one was changed from the page of the guide', async () => {
  const id = await aGame(guide('guide', 'https://guides.example.com/lantern', 'Puzzles'));
  const [{ id: link }] = await linksOf(id);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/guide?link=${link}` });
  await screen.findByTestId('website');
  await says({ in: 'site', url: 'https://x.example', mark: 5, nth: 0, within: 0.5, share: 0.4 });
  await press('More for Puzzles');
  await press('Edit');
  await fireEvent.changeText(await screen.findByLabelText('Link'), 'https://better.example.org/map');
  await press('Save');
  await waitFor(() =>
    expect(screen.getByTestId('website').props.source).toEqual({ uri: 'https://better.example.org/map' }),
  );
  await press('Back');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  // The old page's place says nothing about the new one.
  expect(await linksOf(id)).toMatchObject([{ url: 'https://better.example.org/map', place: null }]);
  await act(async () => app.unmount());
});

it('saves a website as a PDF, which is a guide of its own', async () => {
  const id = await aGame(guide('guide', 'https://guides.example.com/lantern', 'Puzzles'));
  const [{ id: link }] = await linksOf(id);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/guide?link=${link}` });
  await press('More for Puzzles');
  await press('Save as a PDF');
  await screen.findByText('Loading the whole page to save it...');
  // Going down the page isn't reading.
  await says({ in: 'site', url: 'https://x.example', mark: 5, nth: 0, within: 0.5, share: 0.9 });
  await says({ ready: 'file', title: 'Lantern', lines: [] }, 'https://guides.example.com/lantern?page=2');
  await screen.findByText(/^Saved as a PDF/);
  expect(mockSave).toHaveBeenCalledWith('https://guides.example.com/lantern?page=2', 'Puzzles');
  expect(await linksOf(id)).toMatchObject([
    { label: 'Puzzles', place: null },
    { label: 'Puzzles, saved', url: mockPdf, kind: 'guide' },
  ]);
  await press('Undo');
  await waitFor(() => expect(screen.queryByText(/^Saved as a PDF/)).toBeNull());
  expect(await linksOf(id)).toHaveLength(1);
  await act(async () => app.unmount());
});

it('makes notes and to-dos of a website, only what was picked', async () => {
  const id = await aGame(guide('guide', 'https://guides.example.com/lantern', 'Puzzles'));
  const [{ id: link }] = await linksOf(id);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/guide?link=${link}` });
  await press('More for Puzzles');
  await press('Make notes and to-dos');
  await screen.findByText('Loading the whole page to read it...');
  await says({
    ready: 'notes',
    title: 'Lantern',
    lines: [
      { as: 'head', text: 'The mine' },
      { as: 'step', text: 'Take the key' },
      { as: 'step', text: 'Skip this ad' },
      { as: 'head', text: 'Tower' },
      { as: 'words', text: 'It turns at night.' },
    ],
  });
  await screen.findByText('Nothing picked yet');
  const pick = async (name: string) => fireEvent.press(await screen.findByRole('radio', { name }));
  await press(/^The mine, 2 lines/);
  await pick('To-do with steps');
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Skip this ad' }));
  await press(/^Tower, 1 line/);
  await pick('Note');
  await press('Add 1 note and 1 to-do');
  await screen.findByText('Added 1 note and 1 to-do');
  const entries = () => withJournal((journal) => journal.entries.list(id));
  const all = await entries();
  expect(all.filter(({ parentId }) => !parentId)).toMatchObject([
    { kind: 'todo', text: 'The mine', goalAt: expect.any(String), steps: [{ text: 'Take the key' }] },
    {
      kind: 'note',
      text: 'Tower\n\nIt turns at night.\n\nFrom [Puzzles](https://guides.example.com/lantern)',
    },
  ]);
  await press('Undo');
  await waitFor(() => expect(screen.queryByText('Added 1 note and 1 to-do')).toBeNull());
  expect((await entries()).filter(({ parentId }) => !parentId)).toEqual([]);
  await act(async () => app.unmount());
});

it('plays a YouTube guide and offers YouTube when that is not allowed', async () => {
  const id = await aGame(guide('guide', 'https://youtu.be/dQw4w9WgXcQ', 'All shells'));
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press('Watch');
  const { source } = screen.getByTestId('website').props;
  expect(source.html).toContain("videoId: 'dQw4w9WgXcQ'");
  expect(source.baseUrl).toMatch(/^https:\/\/[\w.]+$/);
  await says({ in: 'video', seconds: 90, of: 600 });
  await says({ error: 150 });
  await screen.findByRole('button', { name: 'Open in YouTube' });
  expect((await linksOf(id))[0].place).toMatchObject({ seconds: 90 });
  await act(async () => app.unmount());
});

it('says that a video has no connection, and not that it only plays on YouTube', async () => {
  const id = await aGame(guide('guide', 'https://youtu.be/dQw4w9WgXcQ', 'All shells'));
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press('Watch');
  expect(screen.getByTestId('website').props.source.html).toContain('isOffline: true');
  await says({ isOffline: true });
  await screen.findByText('The video didn’t load. Check your connection.');
  await act(async () => app.unmount());
});

it('adds a manual from a PDF, and lets go of the file when it is deleted for good', async () => {
  const id = await aGame();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await press('+ Manual');
  await press('Pick a PDF');
  expect((await screen.findByLabelText('Name')).props.value).toBe('Lantern manual');
  // A browser can't get to a file in the app.
  expect(screen.getByRole('checkbox', { name: 'Guide' })).toBeTruthy();
  expect(screen.queryByRole('checkbox', { name: 'Wiki' })).toBeNull();
  await press('Save');
  await screen.findByRole('button', { name: 'Full page, Lantern manual' });
  const [saved] = await linksOf(id);
  expect(saved).toMatchObject({ kind: 'manual', url: mockPdf });
  await press('Read');
  await screen.findByText(/isn’t on this phone/);
  await act(async () => app.unmount());

  await withJournal((journal) => journal.links.remove(saved.id));
  const deleted = await renderRouter('./src/app', { initialUrl: '/deleted' });
  await press(/^Delete.*forever/);
  await press(/^(Yes|Delete)/);
  await waitFor(() => expect(mockDrop).toHaveBeenCalledWith(['cd'.repeat(32)]));
  await act(async () => deleted.unmount());
});

it('gets a PDF by its link, and can still add the link as a website', async () => {
  const id = await aGame();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/link?kind=manual` });
  mockFetch.mockRejectedValueOnce(new ValidationError('There is no PDF behind that link.'));
  const type = async (url: string) => fireEvent.changeText(await screen.findByLabelText('Link'), url);
  await type('manuals.example/Lantern_Hollow.pdf');
  await press('Save');
  await screen.findAllByText('There is no PDF behind that link.');
  await press('Add it as a website');
  await screen.findByRole('button', { name: /^Full page/ });
  expect((await linksOf(id))[0].url).toBe('https://manuals.example/Lantern_Hollow.pdf');
  await act(async () => app.unmount());
});

it('names a PDF that came by its link after its file', async () => {
  const id = await aGame();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/link?kind=manual` });
  await fireEvent.changeText(
    await screen.findByLabelText('Link'),
    'https://manuals.example/Lantern_Hollow.pdf',
  );
  await press('Save');
  await screen.findByRole('button', { name: /^Full page/ });
  expect((await linksOf(id))[0]).toMatchObject({
    kind: 'manual',
    url: mockPdf,
    label: 'Lantern Hollow',
    start: null,
  });
  await act(async () => app.unmount());
});

it('keeps a PDF that a website led to', async () => {
  const id = await aGame(guide('guide', 'https://guides.example.com/lantern', 'Walkthrough'));
  const [site] = await linksOf(id);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/guide?link=${site.id}` });
  const page = await screen.findByTestId('website');
  const goes = async (url: string) =>
    act(async () => page.props.onShouldStartLoadWithRequest({ url, isTopFrame: true }));
  await goes('https://guides.example.com/map.pdf');
  await screen.findByText(/This is a PDF/);
  await goes('https://guides.example.com/lantern');
  expect(screen.queryByText(/This is a PDF/)).toBeNull();
  await goes('https://guides.example.com/map.pdf');
  await press('Keep it');
  await screen.findByText(/The PDF is in your guides/);
  expect((await linksOf(id)).find(({ url }) => url === mockPdf)).toMatchObject({
    kind: 'guide',
    label: 'map',
  });
  await act(async () => app.unmount());
});

it('saves a note with the page of the manual it was made from', async () => {
  const id = await aGame(guide('manual', mockPdf, 'Lantern manual'));
  const [manual] = await linksOf(id);
  const app = await renderRouter('./src/app', {
    initialUrl: `/game/${id}/write?guide=${manual.id}&page=12&of=40&within=0.25`,
  });
  await screen.findByText('From page 12 of “Lantern manual”');
  await fireEvent.changeText(screen.getByLabelText('Note text'), 'Hold both to climb');
  await press('Save');
  await waitFor(() => expect(screen.queryByLabelText('Note text')).toBeNull());
  const made = (await linksOf(id)).find(({ entryId }) => entryId)!;
  expect(made).toMatchObject({ url: mockPdf, start: 12, place: { page: 12, of: 40, within: 0.25 } });
  await act(async () => app.unmount());
  const note = await renderRouter('./src/app', { initialUrl: `/game/${id}/read?entry=${made.entryId}` });
  await screen.findByRole('link', { name: /^Lantern manual, Manual.*page 12$/ });
  await act(async () => note.unmount());
});

it('asks which game a PDF from another app is for', async () => {
  const id = await aGame();
  mockShared.now = [{ id: 'pdf-a', at: 1, kind: 'pdf', file: 'file:///a.pdf', name: 'Tide tables' }];
  expect(redirectSystemPath({ path: 'file:///Documents/Inbox/a.pdf', initial: false })).toBeNull();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('Which game?')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'No game yet' })).toBeNull();
  await press(/^Lantern Hollow/);
  expect(await screen.findByRole('checkbox', { name: 'Manual' })).toBeChecked();
  expect(screen.queryByRole('checkbox', { name: 'Wiki' })).toBeNull();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Guide' }));
  await press('Save');
  await screen.findByText('Saved to Lantern Hollow, Guides');
  expect(await linksOf(id)).toMatchObject([{ kind: 'guide', label: 'Tide tables', url: mockPdf }]);
  await act(async () => app.unmount());
});

it('has the manual in the case, and a button to add one', async () => {
  expect(pdfAddressOf('cd'.repeat(32))).toBe(mockPdf);
  const id = await aGame(guide('manual', mockPdf, 'Lantern manual'));
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press((await screen.findAllByRole('button', { name: /^Lantern Hollow/ })).at(-1)!);
  await screen.findByTestId('held-up');
  await act(async () => screen.getByTestId('held-up').props.onAccessibilityTap());
  await press('Manual');
  await screen.findByTestId('growing-booklet', { includeHiddenElements: true });
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/guide`), { timeout: 3000 });
  await press('Back');
  await waitFor(
    () => expect(screen.queryByTestId('growing-booklet', { includeHiddenElements: true })).toBeNull(),
    { timeout: 3000 },
  );
  await act(async () => app.unmount());
});

describe('the pages of a PDF', () => {
  it.each([
    ['phone', { width: 390, height: 844 }],
    ['beside', { width: 951, height: 669 }],
    ['alone', { width: 669, height: 951 }],
  ])('lays the controls out for %s', (room, size) => expect(readingRoomFor(size)).toBe(room));
});

it('opens a manual that was found with Search inside the app', async () => {
  await aGame(guide('manual', mockPdf, 'The booklet'));
  const app = await renderRouter('./src/app', { initialUrl: '/search' });
  const box = await screen.findByLabelText('Search your journal');
  // Part of the name its file has in the app, which nobody typed.
  await fireEvent.changeText(box, 'cdcd');
  expect(await screen.findByText('Nothing with those words.')).toBeTruthy();
  await fireEvent.changeText(box, 'booklet');
  await press(/^The booklet/);
  await waitFor(() => expect(screen).toHavePathname(expect.stringMatching(/\/guide$/)));
  await app.unmount();
});
