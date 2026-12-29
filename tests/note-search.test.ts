import { wordsToSearch } from '@/domain/writing/note-search';

const note = (text: string, hidden: string[] = []) => ({ text, hidden });

it('looks for the game and the first line of the note, without its signs', () => {
  expect(wordsToSearch('Lantern Hollow', note('# The **old** mill\n\nIt hums at night'))).toBe(
    'Lantern Hollow The old mill',
  );
});

it('cuts a long line after a whole word', () => {
  const words = wordsToSearch('Tidewatch', note('bell '.repeat(40)))!;
  expect(words).toBe(`Tidewatch ${'bell '.repeat(16).trim()}`);
  expect(wordsToSearch('Tidewatch', note('x'.repeat(200)))).toBe(`Tidewatch ${'x'.repeat(80)}`);
});

it('gives no words for something with a hidden name', () => {
  expect(wordsToSearch('Tidewatch', note('Hidden note', ['text']))).toBeNull();
  expect(wordsToSearch('Tidewatch', note('The gate', ['solution']))).toBe('Tidewatch The gate');
});
