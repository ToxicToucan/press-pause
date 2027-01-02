import {
  addressOf,
  describeStart,
  nameOfLink,
  nameOfSaved,
  parseLink,
  parseStart,
  parseUrl,
  searchFor,
} from '@/domain/journal/link';
import { blankPerson } from '@/domain/world/person';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const wholeGame = { personId: null, placeId: null, entryId: null };
const wiki = (url: string) => parseLink({ kind: 'wiki', url, label: '', language: '', start: '' });

describe('addresses', () => {
  it.each([
    ['https://example.com/wiki/Lantern', 'https://example.com/wiki/Lantern'],
    [' example.com/guide ', 'https://example.com/guide'],
    ['http://example.com', 'http://example.com/'],
    ['wiki.example.com:8080/a', 'https://wiki.example.com:8080/a'],
  ])('takes %s', (typed, saved) => expect(parseUrl(typed)).toBe(saved));

  it.each([
    'javascript:alert(1)',
    'file:///etc/passwd',
    'data:text/html,hello',
    'tel:5551234',
    'shortcuts://run',
    'https://user:pass@example.com',
    'just some words',
    'word',
    '',
  ])('refuses "%s"', (typed) => expect(() => parseUrl(typed)).toThrow());

  it('starts a video partway in, where the site can', () => {
    expect(parseStart('12:34')).toBe(754);
    expect(parseStart('1:02:03')).toBe(3723);
    expect(parseStart('5')).toBe(300);
    expect(parseStart(' ')).toBeNull();
    expect(() => parseStart('12:75')).toThrow();
    expect(describeStart(3723)).toBe('1:02:03');
    expect(addressOf({ url: 'https://www.youtube.com/watch?v=abc', start: 754 })).toBe(
      'https://www.youtube.com/watch?v=abc&t=754s',
    );
    expect(addressOf({ url: 'https://example.com/video', start: 754 })).toBe('https://example.com/video');
  });

  it('looks names up inside the wiki the player picked', () => {
    const search = (url: string | null) => searchFor('Spider Faces', 'Lantern Hollow', url);
    expect(search('https://lantern.fandom.com/ja/wiki/Home')).toBe(
      'https://lantern.fandom.com/ja/wiki/Special:Search?search=Spider%20Faces&query=Spider%20Faces',
    );
    expect(search('https://lantern.wiki.gg/')).toContain('https://lantern.wiki.gg/wiki/Special:Search?');
    expect(search('https://guides.example.com/lantern')).toContain('q=site%3Aguides.example.com%20Spider');
    expect(search(null)).toContain('q=Spider%20Faces%20Lantern%20Hollow%20wiki');
  });
});

it('keeps one main wiki per game and brings deleted links back', async () => {
  const journal = await open('a');
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  const other = await journal.games.add({ title: 'Tidewatch' });
  const first = await journal.links.add(id, wiki('one.example.com'), wholeGame, true);
  await journal.links.add(other.id, wiki('three.example.com'), wholeGame, true);
  const second = await journal.links.add(id, wiki('two.example.com'), wholeGame, true);
  const names = async () =>
    (await journal.links.list(id)).map((link) => [nameOfLink(link), link.isMain] as const);
  expect(await names()).toEqual([
    ['two.example.com', true],
    ['one.example.com', false],
  ]);

  // The main one is deleted and another takes over before it comes back.
  await journal.links.remove(second);
  await journal.links.edit(id, first, { ...wiki('one.example.com'), label: 'Lantern wiki' }, true);
  await journal.links.restore(second);
  expect(await names()).toEqual([
    ['Lantern wiki', true],
    ['two.example.com', false],
  ]);
  expect((await journal.links.list(other.id))[0].isMain).toBe(true);
  await journal.links.edit(id, first, wiki('one.example.com'), false);
  expect((await names()).some(([, isMain]) => isMain)).toBe(false);
  await journal.close();
});

it('keeps a link to a character through a restart and a backup', async () => {
  const journal = await open('a');
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  const personId = await journal.people.add(id, { ...blankPerson, name: 'Spider Faces' });
  await journal.links.add(id, wiki('example.com/wiki/Mirelle'), { ...wholeGame, personId }, false);
  const saved = await journal.links.list(id);
  expect(saved).toMatchObject([{ personId, url: 'https://example.com/wiki/Mirelle' }]);
  const backup = await journal.backup.create();
  await journal.links.remove(saved[0].id);
  await journal.close();

  const again = await open('b');
  expect(await again.links.list(id)).toEqual([]);
  await again.backup.restore(backup);
  expect(await again.links.list(id)).toEqual(saved);
  await again.close();
});

it('gives the PDF of a website a name that its form takes', () => {
  expect(nameOfSaved('Maps')).toBe('Maps, saved');
  const label = nameOfSaved('🗺'.repeat(100));
  const link = { kind: 'guide', url: 'https://example.com', label, language: '', start: '' } as const;
  expect(parseLink(link).label).toBe(label);
});

it('keeps the start of a video that is a manual, and the page of a PDF', () => {
  const typed = { kind: 'manual', label: '', language: '', start: '1:30' } as const;
  expect(parseLink({ ...typed, url: 'https://youtu.be/dQw4w9WgXcQ' }).start).toBe(90);
  const url = `pdf:${'ab'.repeat(32)}`;
  expect(parseLink({ ...typed, url, start: '' }).start).toBeNull();
  expect(parseLink({ ...typed, url, start: '12' }).start).toBe(12);
});
