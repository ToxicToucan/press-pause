/** + Note and + To-do with the list under them, for one person, place or tab. */

import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/games/game';
import { useEntries, usePeople } from '@/state/records';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Entries } from './entries';
import { writeEntry, type WriteParams } from './entry-actions';
import { Panel } from '@/components/page/panel';
import { openDrawing } from './game-routes';
import { WriteChoice } from './write-choice';

/** The ways to write something down or to draw it, already linked to a person, place or tab. */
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
      <WriteChoice
        small
        icon="draw"
        label="New drawing"
        about="A sheet for a finger or a pencil"
        onPress={() =>
          openDrawing({ id: params.id, person: params.person, place: params.place, tab: params.tab })
        }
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
      fills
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
        { label: 'Draw', onPress: () => openDrawing({ id: game.id }) },
        { label: 'Search', onPress: search },
      ]}>
      <WriteButtons id={game.id} />
      {entries.length > 5 && <Button label="Search this game" kind="quiet" small onPress={search} />}
      {entries.length === 0 && <AppText tone="textMuted">Nothing written yet.</AppText>}
      <Entries entries={entries} all={entries} people={people} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: space.sm },
});
