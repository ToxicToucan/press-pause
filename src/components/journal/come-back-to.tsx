/** Come back to: doors that didn't open and notes that aren't solved. */

import { View } from 'react-native';

import type { Entry } from '@/domain/journal/entry';
import { floorOf, floorsOn, sayFloor } from '@/domain/maps/floors';
import { shutDoors, type ShutDoor } from '@/domain/maps/map-words';
import type { GameMap } from '@/domain/maps/map';
import type { Person } from '@/domain/world/person';
import { doors, stateOf } from '@/domain/maps/stamps';
import { mayOpen, maySolve } from '@/domain/journal/try-here';
import { useRuledOutUses } from '@/state/records';
import { AppText } from '@/components/ui/app-text';
import { DoorIcon } from '@/components/maps/door-icon';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';

import { Entries } from './entries';
import { openMapNear } from './game-routes';

export const comeBackTo = 'Come back to';

type Props = { gameId: string; maps: GameMap[]; goBack: Entry[]; all: Entry[]; people: Person[] };

/**
 * The doors that didn't open yet, with what they need, and everything else to go back for. What the
 * player may have something for comes first, by the words they used. That is only a guess, and says so.
 */
export function ComeBackTo({ gameId, maps, goBack, all, people }: Props) {
  const notHere = useRuledOutUses(gameId) ?? [];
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

/** What waits in one place. */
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
