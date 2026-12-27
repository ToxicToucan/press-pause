import { View } from 'react-native';

import { AppText } from './app-text';
import { Button } from './button';
import { ComeBackTo } from './come-back-to';
import { Entries } from './entries';
import { FromPicture } from './from-picture';
import { LinkRow } from './link-row';
import { MapsBox, PretendMap } from './maps-box';
import { Panel } from './panel';
import { openPlace, writePlace } from './world-links';
import { placeIdsOf } from '@/domain/entry';
import { canSolve } from '@/domain/finds';
import { isInside, placeTree } from '@/domain/place';
import { useEntries, useMaps, usePeople, usePlaces } from '@/state/journal-provider';

/** The Maps tab: the maps of a game, its places and what is left to do there. */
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
      {maps.length === 0 ? <PretendMap gameId={id} /> : <MapsBox gameId={id} />}
      <Panel main fills label="Places" note={places.length > 0 ? String(places.length) : undefined}>
        <FromPicture gameId={id} kind="place">
          <Button label="+ Place" kind="quiet" onPress={() => writePlace(id)} />
        </FromPicture>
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
      <ComeBackTo gameId={id} maps={maps} goBack={goBack} all={entries} people={people} />
      {lost.length > 0 && (
        <Panel label="No place yet" note={String(lost.length)}>
          <Entries entries={lost} all={entries} people={people} />
        </Panel>
      )}
    </>
  );
}
