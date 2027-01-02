import { readFileSync } from 'node:fs';

import { startsLikePdf, titleOfFile } from '@/domain/files/pdf';
import { kindOfLink } from '@/domain/files/shared-in';
import {
  asMarkdown,
  guidesOf,
  isToPage,
  manualOf,
  mediumOf,
  nameOfLink,
  parseLink,
  typeOfGuide,
  type LinkKind,
} from '@/domain/journal/link';
import { pdfAddressOf, pdfIn, youtubeVideoIn } from '@/domain/journal/link-address';
import {
  describePlace,
  addressOfSender,
  isOnSameSite,
  parsePlace,
  toPlace,
  writePlace,
  type SitePlace,
} from '@/domain/journal/reading-place';
import { startAt, videoPage } from '@/components/guides/video-page';
import { siteScript } from '@/components/guides/site-script';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const wholeGame = { personId: null, placeId: null, entryId: null };
const pdf = pdfAddressOf('AB'.repeat(32));
const link = (kind: LinkKind, url: string, label = '') =>
  parseLink({ kind, url, label, language: '', start: '' });
const site: SitePlace = {
  in: 'site',
  url: 'https://guides.example.com/lantern',
  mark: 4_000_000_000,
  nth: 2,
  within: 0.25,
  share: 0.42,
};

it('tells a PDF, a video and a website apart', () => {
  expect(pdfIn(pdf)).toBe('ab'.repeat(32));
  expect(pdfIn('pdf:../../journal')).toBeNull();
  expect(() => link('guide', 'pdf:../../journal')).toThrow();
  for (const url of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5s',
    'https://youtu.be/dQw4w9WgXcQ?si=x',
    'https://m.youtube.com/shorts/dQw4w9WgXcQ',
  ]) {
    expect(youtubeVideoIn(url)).toBe('dQw4w9WgXcQ');
    expect(mediumOf(url)).toBe('video');
    expect(kindOfLink(url)).toBe('guide');
  }
  for (const url of [
    'https://www.youtube.com/@channel',
    'https://notyoutube.com/watch?v=dQw4w9WgXcQ',
    "https://youtu.be/'};alert(1)",
  ]) {
    expect(youtubeVideoIn(url)).toBeNull();
    expect(mediumOf(url)).toBe('site');
  }
  expect(typeOfGuide(link('manual', pdf))).toBe('manual');
  expect(typeOfGuide(link('guide', pdf))).toBe('pdf');
  // A hidden one has no address.
  expect(typeOfGuide({ kind: 'guide', url: '' })).toBe('site');
  expect(nameOfLink(link('manual', pdf))).toBe('PDF');
  expect(asMarkdown(link('manual', pdf, 'Lantern manual'))).toBe('Lantern manual (a PDF in the app)');
  expect(startsLikePdf(new TextEncoder().encode('\n%PDF-1.7'))).toBe(true);
  expect(startsLikePdf(new TextEncoder().encode('<html>'))).toBe(false);
  expect(titleOfFile('Lantern_Hollow__Manual.PDF')).toBe('Lantern Hollow Manual');
});

it('only takes a real place from a website', () => {
  expect(toPlace(site)).toEqual(site);
  expect(toPlace({ ...site, words: 'extra' })).toEqual(site);
  for (const wrong of [
    null,
    'site',
    { ...site, url: 'javascript:alert(1)' },
    { ...site, share: 7 },
    { ...site, nth: -1 },
    { in: 'pdf', page: 9, of: 3 },
    { in: 'video', seconds: 1.5, of: 9 },
  ]) {
    expect(toPlace(wrong)).toBeNull();
  }
  expect(parsePlace('half a pla')).toBeNull();
  expect(parsePlace(writePlace({ place: site, at: 7 }))).toEqual({ place: site, at: 7 });
  expect(isOnSameSite('https://www.example.com/a', 'https://m.example.com/b')).toBe(true);
  expect(isOnSameSite('https://example.com', 'https://ads.other.com')).toBe(false);
  expect(isOnSameSite('https://en.m.example.org/a', 'https://en.example.org/a')).toBe(true);
  // Android knows only the site a message came from. An iPhone knows the page, and then nothing else counts.
  const page = 'https://example.com/guide?part=2';
  expect(addressOfSender('https://example.com', page)).toBe(page);
  expect(addressOfSender('https://example.com/', page)).toBe('https://example.com/');
  expect(addressOfSender('https://example.com', 'https://example.com.other.com/a')).toBe(
    'https://example.com',
  );
  expect(addressOfSender('https://example.com', undefined)).toBe('https://example.com');
  expect([
    describePlace(site),
    describePlace({ in: 'pdf', page: 12, of: 40 }),
    describePlace({ in: 'pdf', page: 1, of: 40 }),
    describePlace({ in: 'video', seconds: 754, of: 3723 }),
  ]).toEqual(['42% down the page', 'Page 12 of 40', null, '12:34 of 1:02:03']);
});

it('makes pages that a guide can not break out of', () => {
  expect(siteScript({ ...site, url: 'https://a.example/</script>' })).not.toContain('</script>');
  expect(videoPage('dQw4w9WgXcQ', 12.7, 'https://app.example')).toContain('start: 12,');
  // A video that was watched to its end begins again.
  expect([startAt(300, 302), startAt(200, 302), startAt(200, 0)]).toEqual([0, 200, 200]);
  // An iPhone can't turn a function of the app back into words.
  expect(readFileSync('src/components/guides/site-script.ts', 'utf8')).not.toContain('.toString()');
});

it('keeps the page a note was made from, and the guide goes on by itself', async () => {
  const journal = await open('n');
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  const manual = await journal.links.add(id, link('manual', pdf, 'Manual'), wholeGame, false);
  const place = { in: 'pdf', page: 12, of: 40, within: 0.25 } as const;
  const note = await journal.entries.add({
    gameId: id,
    kind: 'note',
    text: 'Hold both to climb',
    from: { link: { ...link('manual', pdf, 'Manual'), start: 12 }, place },
  });
  const ofNote = async () => (await journal.links.list(id)).find(({ entryId }) => entryId === note.id)!;
  expect(await ofNote()).toMatchObject({ kind: 'manual', url: pdf, start: 12, place });
  expect(isToPage(await ofNote())).toBe(true);
  // It isn't a second manual of the game.
  expect(guidesOf(await journal.links.list(id)).map((one) => one.id)).toEqual([manual]);

  // Another page means another spot, and another name doesn't.
  const edit = async (start: string, label: string) =>
    journal.links.edit(
      id,
      (await ofNote()).id,
      parseLink({ kind: 'manual', url: pdf, label, language: '', start }),
      false,
    );
  await edit('12', 'Climbing');
  expect((await ofNote()).place).toEqual(place);
  await edit('14', 'Climbing');
  expect(await ofNote()).toMatchObject({ start: 14, place: null });
  expect(() => parseLink({ kind: 'manual', url: pdf, label: '', language: '', start: 'x' })).toThrow(
    'such as 12',
  );

  // The PDF is still needed by the note when the manual is gone.
  await journal.links.remove(manual);
  expect(await journal.links.pdfs()).toEqual(['ab'.repeat(32)]);
  await journal.close();
});

it('keeps manuals, places and PDFs through a new playthrough, a backup and hiding', async () => {
  const journal = await open('a');
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  const guide = await journal.links.add(id, link('guide', site.url, 'Puzzles'), wholeGame, false);
  const manual = await journal.links.add(id, link('manual', pdf, 'Manual'), wholeGame, false);
  await journal.links.add(id, link('wiki', 'wiki.example.com'), wholeGame, false);
  const list = () => journal.links.list(id);
  // The manual comes first until something was read.
  expect(guidesOf(await list()).map(nameOfLink)).toEqual(['Manual', 'Puzzles']);
  await journal.links.keepPlace(guide, site);
  expect(guidesOf(await list()).map(nameOfLink)).toEqual(['Puzzles', 'Manual']);
  await journal.links.keepPlace(manual, { in: 'pdf', page: 3, of: 9 }, true);
  expect(manualOf(await list())).toMatchObject({ kind: 'manual', place: { page: 3 } });
  expect(await journal.links.pdfs()).toEqual(['ab'.repeat(32)]);

  // A new name keeps the place, and a new address doesn't.
  await journal.links.edit(id, guide, link('guide', site.url, 'All puzzles'), false);
  expect((await list()).find((one) => one.id === guide)?.place).toEqual(site);
  await journal.links.edit(id, guide, link('guide', 'other.example.com'), false);
  expect((await list()).find((one) => one.id === guide)?.place).toBeNull();
  await journal.links.keepPlace(guide, { ...site, url: 'https://other.example.com/' });

  const saved = await list();
  const backup = await journal.backup.create();
  await journal.hidden.set(id, 'link', guide, { parts: ['url'], label: null });
  // Its place has the address in it.
  expect((await list()).find((one) => one.id === guide)).toMatchObject({ url: '', place: null });

  await journal.links.remove(manual);
  // Deleted can bring it back, so its file stays.
  expect(await journal.links.pdfs()).toHaveLength(1);
  await journal.trash.eraseAll();
  expect(await journal.links.pdfs()).toEqual([]);
  await journal.drafts.set('link/new', JSON.stringify({ url: pdf }));
  expect(await journal.links.pdfs()).toHaveLength(1);
  await journal.backup.restore(backup);
  expect(await list()).toEqual(saved);
  await journal.close();
});
