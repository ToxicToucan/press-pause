import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Entries, writeEntry } from '@/components/entries';
import { Field } from '@/components/field';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { backTo } from '@/components/world-links';
import { findGroups, groupOf, isFindGroup } from '@/domain/finds';
import { fold } from '@/domain/person';
import { useEntries, useGame, usePeople } from '@/state/journal-provider';

const searchFrom = 8;

/** Every discovery filed in one section, such as Codes. */
export default function FindsScreen() {
  const { id, group } = useLocalSearchParams<{ id: string; group: string }>();
  const game = useGame(id);
  const entries = useEntries(id);
  const people = usePeople(id);
  const [typed, setTyped] = useState('');
  if (!game || !entries || !people || !isFindGroup(group)) return <Screen />;

  const { label, plural } = findGroups[group];
  const mine = entries.filter((entry) => groupOf(entry) === group);
  const shown = mine.filter(({ text, details, place }) =>
    [text, details, place].some((words) => words && fold(words).includes(fold(typed))),
  );
  return (
    <Screen>
      <BackLink onPress={() => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }))} />
      <View>
        <AppText variant="screenTitle">{plural}</AppText>
        <AppText variant="small">{game.title}</AppText>
      </View>
      {mine.length >= searchFrom && (
        <Field label={`Find in ${plural.toLowerCase()}`} value={typed} onChangeText={setTyped} />
      )}
      <Panel main label={plural} note={mine.length > 0 ? String(shown.length) : undefined}>
        {shown.length === 0 && (
          <AppText tone="textMuted">{mine.length > 0 ? 'Nothing matches.' : 'Nothing here yet.'}</AppText>
        )}
        <Entries entries={shown} all={entries} people={people} />
      </Panel>
      <Button label={`+ ${label}`} onPress={() => writeEntry({ id, kind: 'discovery', find: group })} />
      <AppText variant="small">
        To move one somewhere else, open it and tap another section. Its notes and photos stay with it.
      </AppText>
    </Screen>
  );
}
