import { View } from 'react-native';

import type { Entry } from '@/domain/entry';
import { floorOf, floorsOn, sayFloor } from '@/domain/floors';
import { shutDoors, type ShutDoor } from '@/domain/map-words';
import type { GameMap } from '@/domain/map';
import type { Person } from '@/domain/person';
import { doors, stateOf } from '@/domain/stamps';
import { mayOpen, maySolve } from '@/domain/try-here';
import { useNotHere } from '@/state/journal-provider';

import { AppText } from './app-text';
import { DoorIcon } from './door-icon';
import { Entries } from './entries';
import { LinkRow } from './link-row';
import { Panel } from './panel';
import { openMapNear } from './world-links';

export const comeBackTo = 'Come back to';

type Props = { gameId: string; maps: GameMap[]; goBack: Entry[]; all: Entry[]; people: Person[] };

/**
 * The doors that didn't open yet, with what they need, and everything else to go back for. What the
 * player may have something for comes first, by the words they used. That is only a guess, and says so.
 */
export function ComeBackTo({ gameId, maps, goBack, all, people }: Props) {
  const notHere = useNotHere(gameId) ?? [];
  const shut = shutDoors(maps);
  if (shut.length + goBack.length === 0) return null;
  const doorsNow = shut.filter((one) => mayOpen(one, all, notHere));
  const notesNow = goBack.filter((one) => maySolve(one, all, notHere));
  const doorsLater = shut.filter((one) => !doorsNow.includes(one));
  const notesLater = goBack.filter((one) => !notesNow.includes(one));
  const isSorted = doorsNow.length + notesNow.length > 0;
  const lists = { gameId, all, people };
  return (
    <Panel label={comeBackTo} note={String(shut.length + goBack.length)}>
      <Group {...lists} label="You may have what it needs" doors={doorsNow} notes={notesNow} />
      <Group {...lists} label={isSorted ? 'Still looking' : null} doors={doorsLater} notes={notesLater} />
    </Panel>
  );
}

type GroupProps = Pick<Props, 'gameId' | 'all' | 'people'> & {
  label: string | null;
  doors: ShutDoor[];
  notes: Entry[];
};

function Group({ gameId, all, people, label, doors: shut, notes }: GroupProps) {
  if (shut.length + notes.length === 0) return null;
  return (
    <View>
      {label && (
        <AppText variant="small" accessibilityRole="header">
          {label}
        </AppText>
      )}
      {shut.map(({ map, door, spot }) => {
        const state = stateOf(door);
        const name = state === 'locked' ? 'Locked door' : `Door: ${doors[state].toLowerCase()}`;
        return (
          <LinkRow
            key={`${map.id}/${door.x},${door.y},${floorOf(door)}`}
            picture={<DoorIcon state={state} />}
            label={door.needs ? `Needs ${door.needs}` : name}
            about={[door.needs && name, map.name, floorsOn(map).length > 1 && sayFloor(floorOf(door))]
              .filter(Boolean)
              .join(' · ')}
            onPress={() => openMapNear(gameId, map.id, spot)}
          />
        );
      })}
      {notes.length > 0 && <Entries entries={notes} all={all} people={people} />}
    </View>
  );
}
