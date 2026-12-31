/** All connections, as a list. */

import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { ConnectionRows } from '@/components/people-board/connections';
import { Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Panes } from '@/components/page/panes';
import { Screen } from '@/components/page/screen';
import { openBoard, openPeople, writeConnection, writePerson } from '@/components/journal/game-routes';
import { recordStep } from '@/state/board-history';
import { useJournal } from '@/state/journal-context';
import { useBoard, useConnections, usePeople } from '@/state/records';

/** Everything the board does, without a board: who is on it, and what they are to each other. */
export default function ConnectionsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { connections: journal } = useJournal();
  const people = usePeople(id);
  const connections = useConnections(id);
  const board = useBoard(id);
  const { problem, run } = useSave();
  if (!people || !connections || !board) return <Screen />;

  // A hidden connection arrives here without its people, so that is how it is recognized.
  const shown = connections.filter(({ fromId }) => fromId);
  const hidden = connections.filter(({ fromId }) => !fromId);
  // Puts someone on the board or takes them off, with a step for the board's own Undo.
  const toggle = (personId: string) =>
    run(async () => {
      const card = board.cards.find((other) => other.personId === personId);
      if (card) await journal.removeCards(id, [personId]);
      else await journal.addCards(id, [personId], board.cards.at(-1) ?? { x: 0, y: 0 });
      const put = async () => {
        if (card) await journal.moveCard(id, personId, card);
        else await journal.addCards(id, [personId], { x: 0, y: 0 });
      };
      const take = () => journal.removeCards(id, [personId]);
      recordStep(id, card ? { undo: put, redo: take } : { undo: take, redo: put });
    });

  return (
    <Screen wide>
      <BackLink onPress={() => leavePage(() => openPeople(id))} />
      <AppText variant="screenTitle">Connections</AppText>
      <Panes
        first={
          <>
            <Panel
              main
              list={shown.length}
              label="How they're connected"
              note={shown.length > 0 ? String(shown.length) : undefined}>
              {people.length > 1 ? (
                <Button label="+ Connection" onPress={() => writeConnection(id)} />
              ) : (
                <Button label="+ Character or group" onPress={() => writePerson(id)} />
              )}
              {shown.length === 0 && (
                <AppText tone="textMuted">
                  Family, friends, enemies, or just a hunch. Each one is a string on the board too.
                </AppText>
              )}
              <ConnectionRows connections={shown} people={people} />
            </Panel>
            {hidden.length > 0 && (
              <Panel label="Hidden">
                <AppText tone="textMuted">You hid something here. It isn&apos;t on the board.</AppText>
                <ConnectionRows connections={hidden} people={people} />
              </Panel>
            )}
          </>
        }
        second={
          people.length > 0 && (
            <Panel list={people.length} label="On the board">
              <Problem text={problem} />
              <View>
                {people.map((person) => (
                  <CheckRow
                    key={person.id}
                    label={person.name}
                    checked={board.cards.some(({ personId }) => personId === person.id)}
                    onPress={() => void toggle(person.id)}
                  />
                ))}
              </View>
              <Button label="Open the board" kind="quiet" onPress={() => openBoard(id)} />
            </Panel>
          )
        }
      />
    </Screen>
  );
}
