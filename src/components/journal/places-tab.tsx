/** The places of a game, under its maps. */

import { useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { FromPicture } from '@/components/pictures/from-picture';
import { LinkRow } from '@/components/ui/link-row';
import { MapsBox, PretendMap } from '@/components/maps/maps-box';
import { Panel } from '@/components/page/panel';
import { placeIdsOf } from '@/domain/journal/entry';
import { canSolve } from '@/domain/journal/note-categories';
import { fold } from '@/domain/world/person';
import { isInside, placePath, placeTree } from '@/domain/world/place';
import { useEntries, useMaps, usePeople, usePlaces } from '@/state/records';

import { ComeBackTo } from './come-back-to';
import { Entries } from './entries';
import { openPlace, writePlace } from './game-routes';

/** With fewer, all of them are in sight. */
const searchFrom = 8;

/** The Maps tab: the maps of a game, its places and what is left to do there. */
export function PlacesTab({ gameId: id }: { gameId: string }) {
  const places = usePlaces(id);
  const entries = useEntries(id);
  const people = usePeople(id);
  const maps = useMaps(id);
  const [typed, setTyped] = useState('');
  if (!places || !entries || !people || !maps) return null;

  const open = entries.filter((entry) => !entry.doneAt && (entry.kind === 'todo' || canSolve(entry)));
  const goBack = open.filter(({ needsReturn }) => needsReturn);
  const lost = open.filter((entry) => entry.kind === 'discovery' && placeIdsOf(entry).length === 0);
  const words = fold(typed.trim());
  // One that is found stands by itself, so it says what it is in.
  const shown = placeTree(places)
    .filter(({ place }) => [place.name, ...place.aliases].some((name) => fold(name).includes(words)))
    .map(({ place, depth }) => ({
      place,
      depth: words ? 0 : depth,
      about: words && depth > 0 ? `In ${placePath(place.parentId, places)}` : undefined,
    }));
  const leads = (count: number) => (count > 0 ? `${count} to do` : undefined);
  return (
    <>
      {/* A map says where everything is, so it comes first. */}
      {maps.length === 0 ? <PretendMap gameId={id} /> : <MapsBox gameId={id} />}
      <Panel main fills label="Places" note={places.length > 0 ? String(shown.length) : undefined}>
        <FromPicture gameId={id} kind="place">
          <Button label="+ Place" kind="quiet" onPress={() => writePlace(id)} />
        </FromPicture>
        {(places.length >= searchFrom || typed !== '') && (
          <Field label="Find in Places" finds value={typed} onChangeText={setTyped} />
        )}
        {places.length > 0 && shown.length === 0 && <AppText tone="textMuted">Nothing matches.</AppText>}
        {places.length === 0 ? (
          <AppText tone="textMuted">
            Places you type while writing show up here. Write Castle &gt; East Hall for a room inside a
            castle.
          </AppText>
        ) : (
          <View>
            {shown.map(({ place, depth, about }) => (
              <LinkRow
                key={place.id}
                label={place.name}
                about={about}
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
