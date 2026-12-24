import { useState } from 'react';

import { findGroups, groupOf, type FindGroup } from '@/domain/finds';
import { fold } from '@/domain/person';
import { useEntries, usePeople } from '@/state/journal-provider';

import { AppText } from './app-text';
import { Button } from './button';
import { Entries, writeEntry } from './entries';
import { Field } from './field';
import { Panel } from './panel';

const searchFrom = 8;

const empty: Record<FindGroup | 'misc', string> = {
  misc: 'Notes without a category show up here.',
  mystery: 'Anything you can’t explain yet. Tick it when you find out.',
  item: 'Things you found, and what they might be for.',
  puzzle: 'Puzzles you’re stuck on. Tick one when it’s solved.',
  code: 'Safe codes, passwords and door orders. Each one has a Copy button.',
  power: 'What you can do now, such as a double jump.',
};

/** Every discovery filed in one section, such as Codes. Misc has the ones filed in none. */
export function FindsTab({ gameId: id, group }: { gameId: string; group: FindGroup | null }) {
  const entries = useEntries(id);
  const people = usePeople(id);
  const [typed, setTyped] = useState('');
  if (!entries || !people) return null;

  const { label, plural } = group ? findGroups[group] : { label: 'Note', plural: 'Misc' };
  const mine = entries.filter(
    (entry) =>
      !entry.tabId &&
      !entry.parentId &&
      groupOf(entry) === group &&
      (entry.kind === 'discovery' || (!group && entry.kind === 'note')),
  );
  const shown = mine.filter(({ text, details, place }) =>
    [text, details, place].some((words) => words && fold(words).includes(fold(typed))),
  );
  return (
    <Panel
      main={!!group}
      fills={!!group}
      label={plural}
      note={mine.length > 0 ? String(shown.length) : undefined}>
      <Button
        label={`+ ${label}`}
        kind="quiet"
        onPress={() =>
          writeEntry({
            id,
            kind: group ? 'discovery' : 'note',
            find: group ?? undefined,
          })
        }
      />
      {mine.length >= searchFrom && (
        <Field label={`Find in ${plural.toLowerCase()}`} value={typed} onChangeText={setTyped} />
      )}
      {shown.length === 0 && (
        <AppText tone="textMuted">{mine.length > 0 ? 'Nothing matches.' : empty[group ?? 'misc']}</AppText>
      )}
      <Entries
        entries={shown}
        all={entries}
        people={people}
        finished={group === 'mystery' || group === 'puzzle' ? 'solved' : 'resolved'}
      />
      {shown.length > 0 && <AppText variant="small">Tap one to change it or its category.</AppText>}
    </Panel>
  );
}
