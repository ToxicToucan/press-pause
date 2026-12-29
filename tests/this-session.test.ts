import { happenedSince, says, toggleLine } from '@/domain/sessions/this-session';
import type { Entry } from '@/domain/journal/entry';

const entry = (part: Partial<Entry>) =>
  ({
    kind: 'note',
    hidden: [],
    parentId: null,
    doneAt: null,
    steps: [],
    createdAt: '2026-12-01',
    ...part,
  }) as Entry;
const started = '2026-12-29T10:00';

it('has what was finished first, then what was written, and nothing older, open or hidden', () => {
  const step = (id: string, doneAt: string | null) => ({ id, text: `Bell ${id}`, optional: false, doneAt });
  const found = happenedSince(
    [
      entry({ id: 'a', text: '# Old mill\n\nIt hums', createdAt: '2026-12-29T10:05' }),
      entry({ id: 'b', text: 'Written before' }),
      entry({ id: 'c', kind: 'todo', text: 'Still open', createdAt: '2026-12-29T10:06' }),
      entry({ id: 'd', kind: 'todo', text: 'Find the key', doneAt: '2026-12-29T10:30' }),
      entry({ id: 'e', kind: 'todo', text: 'Done before', doneAt: '2026-12-28T10:30' }),
      entry({
        id: 'f',
        kind: 'todo',
        text: 'Ring them',
        steps: [step('1', '2026-12-29T10:20'), step('2', null)],
      }),
      entry({ id: 'g', text: 'A note', hidden: ['details'], createdAt: '2026-12-29T10:05' }),
      entry({ id: 'h', text: 'Find the key', createdAt: '2026-12-29T10:07' }),
      entry({ id: '1', parentId: 'f', kind: 'todo', text: 'Bell 1', doneAt: '2026-12-29T10:20' }),
    ],
    started,
  );
  expect(found.map(({ text }) => text)).toEqual(['Bell 1', 'Find the key', 'Old mill']);
});

it('puts a line in a note and takes only that one out again', () => {
  const typed = 'Rang the bells\n\nThen it rained ';
  const more = toggleLine(typed, 'Find the key');
  expect(more).toBe('Rang the bells\n\nThen it rained\nFind the key');
  expect(says(more, 'Find the key')).toBe(true);
  expect(toggleLine(more, 'Find the key')).toBe('Rang the bells\n\nThen it rained');
  expect(toggleLine(null, 'Find the key')).toBe('Find the key');
});
