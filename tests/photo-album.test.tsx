import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Image, Linking } from 'react-native';

import { appInfo } from '@/config/app-info';
import type { Photo } from '@/domain/pictures/picture';
import { alsoInAlbum, setOrigin } from '@/state/pictures/photo-album';
import { openJournal, type Journal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

type Kept = { id: string; filename: string; width: number; height: number; content: string };
/** Stands in for the iPhone's Photos. */
const mockPhotos = {
  access: 'none' as 'all' | 'limited' | 'none',
  /** What the player answers when iOS asks. */
  answer: 'all' as 'all' | 'limited' | 'none',
  isBroken: false,
  all: [] as Kept[],
  albums: [] as { title: string; ids: string[] }[],
};
/** What is in each file. */
const mockFiles = new Map<string, string>();

jest.mock('expo-media-library', () => {
  class Asset {
    readonly id: string;
    constructor(address: string) {
      this.id = address;
    }
    static async create(uri: string) {
      if (mockPhotos.isBroken) throw new Error('Photos said no.');
      if (!uri.startsWith('file:')) throw new Error('Photos only takes files.');
      const id = `ph://new-${mockPhotos.all.length}`;
      const content = mockFiles.get(uri) ?? '';
      mockPhotos.all.push({ id, filename: 'IMG_9000.JPG', width: 1, height: 1, content });
      return new Asset(id);
    }
    getUri = async () => `file:///library/${this.id}`;
  }
  class Album {
    readonly found: { title: string; ids: string[] };
    constructor(album: { title: string; ids: string[] }) {
      this.found = album;
    }
    static get = async (title: string) => {
      if (mockPhotos.access !== 'all') throw new Error('No full access.');
      const found = mockPhotos.albums.find((album) => album.title === title);
      return found ? new Album(found) : null;
    };
    static create = async (title: string, assets: Asset[]) => {
      mockPhotos.albums.push({ title, ids: [] });
      const album = new Album(mockPhotos.albums.at(-1)!);
      // As on the iPhone, this passes over pictures that aren't there, and `add` doesn't.
      await album.add(assets.filter(({ id }) => mockPhotos.all.some((kept) => kept.id === id)));
      return album;
    };
    add = async (assets: Asset[]) => {
      for (const { id } of assets) {
        if (!mockPhotos.all.some((kept) => kept.id === id)) throw new Error(`${id} isn't in Photos.`);
        if (!this.found.ids.includes(id)) this.found.ids.push(id);
      }
    };
  }
  class Query {
    private sides: Record<string, number[]> = {};
    within(field: string, sides: number[]) {
      this.sides[field] = sides;
      return this;
    }
    exeForMetadata = async () =>
      mockPhotos.all.filter(
        ({ width, height }) => this.sides.width.includes(width) && this.sides.height.includes(height),
      );
  }
  return {
    Asset,
    Album,
    Query,
    AssetField: { WIDTH: 'width', HEIGHT: 'height' },
    getPermissionsAsync: async () => ({ accessPrivileges: mockPhotos.access }),
    requestPermissionsAsync: async () => ({ accessPrivileges: (mockPhotos.access = mockPhotos.answer) }),
  };
});
jest.mock('expo-file-system', () => {
  class File {
    readonly uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    create = () => mockFiles.set(this.uri, '');
    write = (content: string) => mockFiles.set(this.uri, content);
    delete = () => mockFiles.delete(this.uri);
    digest = async () => {
      const kept = mockPhotos.all.find(({ id }) => this.uri === `file:///library/${id}`);
      return kept ? kept.content : mockFiles.get(this.uri);
    };
  }
  return { ...jest.requireActual('expo-file-system'), File, Paths: { cache: 'file:///cache' } };
});

const photo = (): Photo => ({ data: 'c21hbGw=', width: 3, height: 4 });
const inAlbum = () => mockPhotos.albums.map(({ title, ids }) => [title, ...ids]);

beforeEach(() => {
  Object.assign(mockPhotos, { access: 'all', answer: 'all', isBroken: false, all: [], albums: [] });
  mockFiles.clear();
  jest.spyOn(Image, 'getSize').mockResolvedValue({ width: 1206, height: 2622 } as never);
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
});

async function withJournal(isOn: boolean, run: (journal: Journal) => Promise<void>) {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  if (isOn) await journal.settings.set('photoAlbum', 'on');
  await run(journal);
  await journal.close();
}

it('leaves Photos alone until it is turned on', () =>
  withJournal(false, async (journal) => {
    expect(await alsoInAlbum(journal, [photo()], 'Added the photo')).toBe('Added the photo');
    expect(mockPhotos.all).toEqual([]);
    expect(mockPhotos.albums).toEqual([]);
  }));

it('makes one album, also when two pictures come at once', () =>
  withJournal(true, async (journal) => {
    const taken = photo();
    setOrigin(taken, { uri: 'file:///camera.jpg' });
    mockFiles.set('file:///camera.jpg', 'the large one');
    const pasted = photo();
    setOrigin(pasted, { uri: 'data:image/jpeg;base64,cGFzdGVk' });
    const messages = await Promise.all([
      alsoInAlbum(journal, [taken], 'A'),
      alsoInAlbum(journal, [pasted, photo()], 'B'),
    ]);
    expect(messages).toEqual(['A', 'B']);
    expect(inAlbum()).toEqual([[appInfo.name, 'ph://new-0', 'ph://new-1', 'ph://new-2']]);
    // The large ones, and the journal's own where nothing larger is known.
    expect(mockPhotos.all.map(({ content }) => content)).toEqual(['the large one', 'cGFzdGVk', 'c21hbGw=']);
    // Nothing is left behind of what had to be written down first.
    expect([...mockFiles.keys()]).toEqual(['file:///camera.jpg']);
  }));

it('adds a picture that was chosen from Photos without copying it', () =>
  withJournal(true, async (journal) => {
    mockPhotos.all = [{ id: 'ph://A/L0/001', filename: 'IMG_1.HEIC', width: 9, height: 9, content: 'x' }];
    const chosen = photo();
    setOrigin(chosen, { assetId: 'A/L0/001' });
    await alsoInAlbum(journal, [chosen], '');
    await alsoInAlbum(journal, [chosen], '');
    expect(mockPhotos.all).toHaveLength(1);
    expect(inAlbum()).toEqual([[appInfo.name, 'ph://A/L0/001']]);
  }));

it('copies a chosen picture that Photos cannot find, instead of leaving it out', () =>
  withJournal(true, async (journal) => {
    const chosen = photo();
    setOrigin(chosen, { assetId: 'gone/L0/001' });
    expect(await alsoInAlbum(journal, [chosen], 'Saved')).toBe('Saved');
    expect(mockPhotos.all.map(({ content }) => content)).toEqual(['c21hbGw=']);
    expect(inAlbum()).toEqual([[appInfo.name, 'ph://new-0']]);
  }));

it('knows a shared picture that is in Photos already, and never takes another for it', () =>
  withJournal(true, async (journal) => {
    const screen = { width: 1206, height: 2622 };
    mockPhotos.all = [
      { id: 'ph://other', filename: 'IMG_0007.PNG', ...screen, content: 'another one' },
      { id: 'ph://same', filename: 'IMG_0007.PNG', ...screen, content: 'the lift' },
    ];
    mockFiles.set('file:///1.png', 'the lift').set('file:///2.png', 'sent by a friend');
    const [mine, theirs] = [photo(), photo()];
    setOrigin(mine, { uri: 'file:///1.png', name: 'IMG_0007' });
    setOrigin(theirs, { uri: 'file:///2.png', name: 'IMG_0007' });
    await alsoInAlbum(journal, [mine, theirs], '');
    expect(inAlbum()).toEqual([[appInfo.name, 'ph://same', 'ph://new-2']]);
  }));

it('says so when a picture did not get there, and goes on with the next', () =>
  withJournal(true, async (journal) => {
    mockPhotos.isBroken = true;
    expect(await alsoInAlbum(journal, [photo()], 'Added the photo')).toBe(
      'Added the photo, but not to your Photos album',
    );
    mockPhotos.isBroken = false;
    expect(await alsoInAlbum(journal, [photo()], 'Added the photo')).toBe('Added the photo');
    // Taken back in the iPhone's Settings.
    mockPhotos.access = 'limited';
    expect(await alsoInAlbum(journal, [photo()], 'Saved')).toBe('Saved, but not to your Photos album');
  }));

const theSwitch = () => screen.findByRole('switch', { name: 'Save pictures to Photos too' });

it('turns on only with full access, and says where to give it', async () => {
  Object.assign(mockPhotos, { access: 'none', answer: 'limited' });
  const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  await renderRouter('./src/app', { initialUrl: '/more' });
  await fireEvent.press(await screen.findByRole('button', { name: /^Writing and listening/ }));
  await fireEvent.press(await screen.findByRole('button', { name: /^Photos album/ }));
  // Nothing is wrong yet.
  expect(await theSwitch()).not.toBeChecked();
  expect(screen.queryByText(/An album needs full access/)).toBeNull();
  await fireEvent.press(await theSwitch());
  expect(await screen.findByText(/An album needs full access/)).toBeTruthy();
  expect(await theSwitch()).not.toBeChecked();
  await fireEvent.press(screen.getByRole('button', { name: 'Open Settings' }));
  expect(settings).toHaveBeenCalled();

  mockPhotos.answer = 'all';
  await fireEvent.press(await theSwitch());
  await waitFor(async () => expect(await theSwitch()).toBeChecked());
  expect(screen.queryByText(/An album needs full access/)).toBeNull();
});

it('says that it needs access again when the journal came from another phone', async () => {
  await withJournal(true, async () => undefined);
  mockPhotos.access = 'none';
  await renderRouter('./src/app', { initialUrl: '/album' });
  expect(await theSwitch()).toBeChecked();
  expect(await screen.findByText(/An album needs full access/)).toBeTruthy();
});
