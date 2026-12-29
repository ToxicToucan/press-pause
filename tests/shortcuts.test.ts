/** The keys on a PC. */
import { findShortcut, isBrowserKey, sayKeys, shortcuts } from '@/domain/app/shortcuts';

const press = (
  key: string,
  held: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', true>> = {},
) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...held,
});

it('finds what a key does, with Ctrl on a PC and Command on a Mac', () => {
  expect(findShortcut(press('N', { ctrlKey: true }))?.label).toBe('Write something down');
  expect(findShortcut(press('n', { metaKey: true }))?.label).toBe('Write something down');
  expect(findShortcut(press('Escape'))).toMatchObject({ does: 'back' });
  expect(findShortcut(press('ArrowLeft', { altKey: true }))).toMatchObject({ does: 'back' });
});

it('leaves letters, and what the player does with words, alone', () => {
  for (const key of ['n', '1', 'ArrowLeft']) expect(findShortcut(press(key))).toBeUndefined();
  // Redo, and going back a word.
  expect(findShortcut(press('Z', { ctrlKey: true, shiftKey: true }))).toBeUndefined();
  expect(findShortcut(press('ArrowLeft', { ctrlKey: true }))).toBeUndefined();
  for (const key of ['c', 'v', 'x', 'a', 'z', 'y'])
    expect(isBrowserKey(press(key, { ctrlKey: true }))).toBe(false);
});

it('names each key once', () => {
  const names = shortcuts.map(sayKeys);
  expect(new Set(names).size).toBe(names.length);
  expect(names).toContain('Ctrl + N');
  expect(names).toContain('Alt + Left arrow');
});
