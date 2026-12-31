/** The tab of one category of notes, such as Codes. */

import { useState } from 'react';

import { findGroups, general, groupOf, type FindGroup } from '@/domain/journal/note-categories';
import { toWords } from '@/domain/writing/markdown';
import { fold } from '@/domain/world/person';
import { useEntries, usePeople } from '@/state/records';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { FromPicture } from '@/components/pictures/from-picture';
import { Panel } from '@/components/page/panel';

import { Entries } from './entries';
import { writeEntry } from './entry-actions';

const searchFrom = 8;

const empty: Record<FindGroup | 'misc', string> = {
  misc: 'Notes that aren’t in another category show up here.',
  mystery: 'Anything you can’t explain yet. Tap Solved when you find out.',
  item: 'Things you found, and what they might be for.',
  puzzle: 'Puzzles you’re stuck on. Tap Solved when you crack one.',
  code: 'Safe codes, passwords and door orders. Each one has a Copy button.',
  power: 'What you can do now, such as a double jump.',
};

/** Every note in one category, such as Codes. General has the ones in no other. */
export function CategoryTab({ gameId: id, group }: { gameId: string; group: FindGroup | null }) {
  const entries = useEntries(id);
  const people = usePeople(id);
  const [typed, setTyped] = useState('');
  if (!entries || !people) return null;

  const { label, plural } = group ? findGroups[group] : { label: 'Note', plural: general };
  // Steps show with their to-do, and notes on a tab of the player's own show there.
  const mine = entries.filter(
    (entry) =>
      !entry.tabId &&
      !entry.parentId &&
      groupOf(entry) === group &&
      (entry.kind === 'discovery' || (!group && entry.kind === 'note')),
  );
  const shown = mine.filter(({ text, details, place }) =>
    [text, details, place].some((words) => words && fold(toWords(words)).includes(fold(typed))),
  );
  return (
    <Panel main={!!group} fills label={plural} note={mine.length > 0 ? String(shown.length) : undefined}>
      <FromPicture gameId={id} kind={group === 'item' || group === 'power' ? group : null}>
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
      </FromPicture>
      {(mine.length >= searchFrom || typed !== '') && (
        <Field
          label={`Find in ${group ? plural.toLowerCase() : general}`}
          finds
          value={typed}
          onChangeText={setTyped}
        />
      )}
      {shown.length === 0 && (
        <AppText tone="textMuted">{mine.length > 0 ? 'Nothing matches.' : empty[group ?? 'misc']}</AppText>
      )}
      <Entries entries={shown} all={entries} people={people} finished="solved" byHand said={label} />
    </Panel>
  );
}
