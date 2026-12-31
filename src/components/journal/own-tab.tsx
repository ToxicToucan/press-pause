/** A tab the player made. */

import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { toWords } from '@/domain/writing/markdown';
import { fold } from '@/domain/world/person';
import type { OwnTab } from '@/domain/games/own-tab';
import { useEntries, usePeople } from '@/state/records';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { Panel } from '@/components/page/panel';

import { Entries } from './entries';
import { WriteButtons } from './entry-list';

const searchFrom = 8;

/** Edits `tab`, or makes a new one. */
export const writeTab = (id: string, tab?: string) =>
  router.push({ pathname: '/game/[id]/tab-form', params: { id, tab } });

/** Everything filed in a tab the player made: notes and to-dos. */
export function OwnTabPage({ gameId: id, tab }: { gameId: string; tab: OwnTab }) {
  const entries = useEntries(id);
  const people = usePeople(id);
  const [typed, setTyped] = useState('');
  if (!entries || !people) return null;

  const mine = entries.filter(({ tabId, parentId }) => tabId === tab.id && !parentId);
  const shown = mine.filter(({ text, details, place }) =>
    [text, details, place].some((words) => words && fold(toWords(words)).includes(fold(typed))),
  );
  return (
    <Panel main fills label={tab.name} note={mine.length > 0 ? String(shown.length) : undefined}>
      <WriteButtons id={id} tab={tab.id} />
      {(mine.length >= searchFrom || typed !== '') && (
        <Field label={`Find in ${tab.name}`} finds value={typed} onChangeText={setTyped} />
      )}
      {shown.length === 0 && (
        <AppText tone="textMuted">
          {mine.length > 0
            ? 'Nothing matches.'
            : 'Nothing here yet. Anything you write here is in Journal too.'}
        </AppText>
      )}
      <Entries entries={shown} all={entries} people={people} byHand />
      {/* About the tab and not what is in it, so it stays at the end of the page. */}
      <View style={styles.end}>
        <Button label="Change this tab" kind="quiet" small onPress={() => writeTab(id, tab.id)} />
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({ end: { marginTop: 'auto' } });
