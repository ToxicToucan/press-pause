import { View } from 'react-native';

import { AppText } from './app-text';
import { Button } from './button';
import { Entries } from './entries';
import { LinkRow } from './link-row';
import { MapsBox } from './maps-box';
import { Panel } from './panel';
import { openPlace, writeMap, writePlace } from './world-links';
import { placeIdsOf } from '@/domain/entry';
import { canSolve } from '@/domain/finds';
import { isInside, placeTree } from '@/domain/place';
import { useEntries, useMaps, usePeople, usePlaces } from '@/state/journal-provider';
import { space } from '@/theme';

/** The places of a game and what is left to do there. */
export function PlacesTab({ gameId: id }: { gameId: string }) {
  const places = usePlaces(id);
  const entries = useEntries(id);
  const people = usePeople(id);
  const maps = useMaps(id);
  if (!places || !entries || !people || !maps) return null;

  const open = entries.filter((entry) => !entry.doneAt && (entry.kind === 'todo' || canSolve(entry)));
  const goBack = open.filter(({ needsReturn }) => needsReturn);
  const lost = open.filter((entry) => entry.kind === 'discovery' && placeIdsOf(entry).length === 0);
  const leads = (count: number) => (count > 0 ? `${count} to do` : undefined);
  return (
    <>
      {/* A map says where everything is, so it comes first. */}
      <MapsBox gameId={id} />
      <Panel
        main
        fills={maps.length + goBack.length + lost.length === 0}
        label="Places"
        note={places.length > 0 ? String(places.length) : undefined}>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <Button label="+ Place" kind="quiet" onPress={() => writePlace(id)} />
          </View>
          {maps.length === 0 && (
            // Later ones are added from the box above.
            <View style={{ flex: 1 }}>
              <Button label="+ Map" kind="quiet" onPress={() => writeMap(id)} />
            </View>
          )}
        </View>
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
      {goBack.length > 0 && (
        <Panel label="Go back for" note={String(goBack.length)}>
          <Entries entries={goBack} all={entries} people={people} />
        </Panel>
      )}
      {lost.length > 0 && (
        <Panel label="No place yet" note={String(lost.length)}>
          <Entries entries={lost} all={entries} people={people} />
        </Panel>
      )}
    </>
  );
}
