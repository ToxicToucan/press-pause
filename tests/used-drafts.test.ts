import { blankEntry } from '@/domain/journal/entry';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();

it('uses up a draft in the same save as what was written in it, and keeps it when that fails', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  const note = (text: string) => ({ ...blankEntry, kind: 'note' as const, gameId, text });
  const write = () => journal.drafts.set('a', 'Half a thought');

  await write();
  const { id } = await journal.entries.add(note('A thought'), 'a');
  expect(await journal.drafts.get('a')).toBeNull();

  await write();
  await journal.entries.edit(id, { ...blankEntry, text: 'Another thought' }, 'a');
  expect(await journal.drafts.get('a')).toBeNull();

  await write();
  await journal.inbox.add('A line', 'a');
  expect(await journal.drafts.get('a')).toBeNull();

  await write();
  await expect(journal.entries.add(note(' '), 'a')).rejects.toThrow();
  await expect(journal.entries.edit(id, { ...blankEntry, text: ' ' }, 'a')).rejects.toThrow();
  expect(await journal.drafts.get('a')).toBe('Half a thought');
  await journal.close();
});
