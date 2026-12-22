import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/game';
import { useEntries, usePeople } from '@/state/journal-provider';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Entries, writeEntry, type WriteParams } from './entries';
import { Panel } from './panel';

const kinds = [
  ['discovery', '+ Discovery'],
  ['todo', '+ To-do'],
  ['note', '+ Note'],
] as const;

/** Buttons that start a new entry, already linked to a person or place. */
export function WriteButtons(params: Omit<WriteParams, 'kind'>) {
  return (
    <View style={styles.actions}>
      {kinds.map(([kind, label]) => (
        <View key={kind} style={styles.action}>
          <Button label={label} kind="quiet" small onPress={() => writeEntry({ ...params, kind })} />
        </View>
      ))}
    </View>
  );
}

/** Everything written about a game, and the buttons that add to it. */
export function EntryList({ game }: { game: Game }) {
  const entries = useEntries(game.id);
  const people = usePeople(game.id);
  if (!entries || !people) return null;
  return (
    <Panel main label="Journal" note={entries.length > 0 ? String(entries.length) : undefined}>
      <WriteButtons id={game.id} />
      {entries.length > 5 && (
        <Button
          label="Search this game"
          kind="quiet"
          small
          onPress={() => router.push({ pathname: '/search', params: { game: game.id } })}
        />
      )}
      {entries.length === 0 && (
        <AppText tone="textMuted">
          Nothing written yet. Save a door to come back to, something to do next, or whatever you want to
          remember.
        </AppText>
      )}
      <Entries entries={entries} all={entries} people={people} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: { flexGrow: 1 },
});
