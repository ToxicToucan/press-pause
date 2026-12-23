import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Entries } from '@/components/entries';
import { LinkRow } from '@/components/link-row';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { backTo, openPlace, writePlace } from '@/components/world-links';
import { placeIdsOf } from '@/domain/entry';
import { isInside, placeTree } from '@/domain/place';
import { useEntries, useGame, usePeople, usePlaces } from '@/state/journal-provider';

export default function PlacesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = useGame(id);
  const places = usePlaces(id);
  const entries = useEntries(id);
  const people = usePeople(id);
  if (!game || !places || !entries || !people) return <Screen />;

  const open = entries.filter(({ kind, doneAt }) => kind !== 'note' && !doneAt);
  const goBack = open.filter(({ needsReturn }) => needsReturn);
  const lost = open.filter((entry) => entry.kind === 'discovery' && placeIdsOf(entry).length === 0);
  const leads = (count: number) => (count > 0 ? `${count} open` : undefined);
  return (
    <Screen>
      <BackLink onPress={() => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }))} />
      <View>
        <AppText variant="screenTitle">Places</AppText>
        <AppText variant="small">{game.title}</AppText>
      </View>
      {goBack.length > 0 && (
        <Panel main label="Go back for" note={String(goBack.length)}>
          <Entries entries={goBack} all={entries} people={people} />
        </Panel>
      )}
      <Panel label="All places" note={places.length > 0 ? String(places.length) : undefined}>
        {places.length === 0 ? (
          <AppText tone="textMuted">
            Places you type while writing show up here. Write Castle &gt; East Hall for a room inside a
            castle.
          </AppText>
        ) : (
          <View>
            {placeTree(places).map(({ place, depth }) => (
              <LinkRow
                key={place.id}
                label={place.name}
                depth={depth}
                value={leads(
                  open.filter((entry) => placeIdsOf(entry).some((at) => isInside(at, place.id, places)))
                    .length,
                )}
                onPress={() => openPlace(id, place.id)}
              />
            ))}
          </View>
        )}
      </Panel>
      <Button label="+ Place" kind="quiet" onPress={() => writePlace(id)} />
      {lost.length > 0 && (
        <Panel label="No place yet" note={String(lost.length)}>
          <Entries entries={lost} all={entries} people={people} />
        </Panel>
      )}
    </Screen>
  );
}
