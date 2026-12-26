import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/game';
import { useEntries, usePeople } from '@/state/journal-provider';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Entries, writeEntry, type WriteParams } from './entries';
import { Panel } from './panel';
import { JournalGoals } from './session-goals';
import { WriteChoice } from './write-choice';

/** The two ways to write something down, already linked to a person, place or tab. */
export function WriteButtons(params: Omit<WriteParams, 'kind' | 'shape' | 'find'>) {
  return (
    <View style={styles.actions}>
      <WriteChoice
        icon="notes"
        label="+ Note"
        about="Things to know"
        onPress={() => writeEntry({ ...params, kind: 'note' })}
      />
      <WriteChoice
        icon="todo"
        label="+ To-do"
        about="Things to do"
        onPress={() => writeEntry({ ...params, kind: 'todo' })}
      />
    </View>
  );
}

/** Everything written about a game, and the buttons that add to it. */
export function EntryList({ game }: { game: Game }) {
  const entries = useEntries(game.id);
  const people = usePeople(game.id);
  if (!entries || !people) return null;
  const search = () => router.push({ pathname: '/search', params: { game: game.id } });
  return (
    <Panel
      main
      list={entries.length}
      label="Journal"
      note={entries.length > 0 ? String(entries.length) : undefined}
      menu={[
        {
          label: '+ Note',
          onPress: () => writeEntry({ id: game.id, kind: 'note' }),
        },
        {
          label: '+ To-do',
          onPress: () => writeEntry({ id: game.id, kind: 'todo' }),
        },
        { label: 'Search', onPress: search },
      ]}>
      <JournalGoals gameId={game.id} entries={entries} />
      <WriteButtons id={game.id} />
      {entries.length > 5 && <Button label="Search this game" kind="quiet" small onPress={search} />}
      {entries.length === 0 && <AppText tone="textMuted">Nothing written yet.</AppText>}
      <Entries entries={entries} all={entries} people={people} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: space.md },
});
