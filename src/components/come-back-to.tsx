import type { Entry } from '@/domain/entry';
import { floorOf, floorsOn, sayFloor } from '@/domain/floors';
import { shutDoors } from '@/domain/map-words';
import type { GameMap } from '@/domain/map';
import type { Person } from '@/domain/person';
import { doors, stateOf } from '@/domain/stamps';

import { DoorIcon } from './door-icon';
import { Entries } from './entries';
import { LinkRow } from './link-row';
import { Panel } from './panel';
import { openMapNear } from './world-links';

export const comeBackTo = 'Come back to';

type Props = { gameId: string; maps: GameMap[]; goBack: Entry[]; all: Entry[]; people: Person[] };

/** The doors that didn't open yet, with what they need, and everything else to go back for. */
export function ComeBackTo({ gameId, maps, goBack, all, people }: Props) {
  const shut = shutDoors(maps);
  if (shut.length + goBack.length === 0) return null;
  return (
    <Panel label={comeBackTo} note={String(shut.length + goBack.length)}>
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
      {goBack.length > 0 && <Entries entries={goBack} all={all} people={people} />}
    </Panel>
  );
}
