import app from '../app.json';
import { kindOfLink, toParcel, toSharedIn } from '@/domain/files/shared-in';

const read = (parts: object) => {
  const parcel = toParcel({ id: 'a-1', at: 5, pictures: [], ...parts });
  return parcel && toSharedIn(parcel);
};

it('knows a picture, a page and plain words apart', () => {
  expect(read({ pictures: ['1.heic', '2.png'], text: 'IMG_1' })).toMatchObject({
    kind: 'pictures',
    pictures: ['1.heic', '2.png'],
  });
  expect(read({ url: 'https://example.com/a', title: 'How to  parry\n' })).toMatchObject({
    kind: 'link',
    url: 'https://example.com/a',
    name: 'How to parry',
  });
  expect(read({ text: 'The bell rings at noon' })).toMatchObject({
    kind: 'text',
    text: 'The bell rings at noon',
  });
  expect(read({})).toBeNull();
  expect(read({ text: '  ' })).toBeNull();
});

it('finds the link in words, as YouTube and others share it', () => {
  expect(read({ text: 'https://youtu.be/abc?si=1' })).toMatchObject({
    kind: 'link',
    url: 'https://youtu.be/abc?si=1',
    name: '',
  });
  expect(read({ text: 'All bells, a guide: https://example.com/bells.' })).toMatchObject({
    kind: 'link',
    url: 'https://example.com/bells',
    name: 'All bells, a guide:',
  });
  // Two of them are a list, so nothing is thrown away.
  expect(read({ text: 'https://a.com/1 https://b.com/2' })).toMatchObject({
    kind: 'text',
  });
});

it('keeps a long selection as a note with its address, and shortens a long title', () => {
  const words = 'The lantern keeper only sells oil at night. '.repeat(5).trim();
  expect(read({ text: words, url: 'https://example.com/keeper' })).toMatchObject({
    kind: 'text',
    text: `${words}\nhttps://example.com/keeper`,
  });
  const link = read({
    url: 'https://example.com/a#:~:text=oil',
    title: '👾'.repeat(120),
  });
  expect(link).toMatchObject({ kind: 'link', url: 'https://example.com/a' });
  expect(Array.from((link as { name: string }).name)).toHaveLength(100);
});

it('trusts nothing in the file', () => {
  expect(toParcel(null)).toBeNull();
  expect(toParcel({ id: '../games' })).toBeNull();
  expect(toParcel({ id: 'a', pictures: ['../../journal.db', 3, '1.jpg'] })?.pictures).toEqual(['1.jpg']);
  // Not a web page, so it stays words.
  expect(read({ url: 'javascript:alert(1)' })).toMatchObject({ kind: 'text' });
});

it('guesses what kind of page it is', () => {
  expect(kindOfLink('https://m.youtube.com/watch?v=1')).toBe('video');
  expect(kindOfLink('https://youtu.be/1')).toBe('video');
  expect(kindOfLink('https://lantern.fandom.com/Bell')).toBe('wiki');
  expect(kindOfLink('https://example.com/wiki/Bell')).toBe('wiki');
  expect(kindOfLink('https://example.com/how-to-parry')).toBe('guide');
  expect(kindOfLink('https://notyoutube.com/x')).toBe('guide');
});

it('is part of the build', () => {
  expect(app.expo.plugins).toContain('./plugins/with-share-in');
});
