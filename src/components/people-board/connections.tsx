/** Who is what to whom, as a list. */

import { Pressable } from 'react-native';

import { describeConnection, touches, type Connection } from '@/domain/world/connection';
import type { Person } from '@/domain/world/person';
import { useBoard, useConnections, usePeople } from '@/state/records';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { openBoard, openConnections, openRead, writeConnection } from '@/components/journal/game-routes';

import { BoardPeek, showCards } from './board-view';

/** Who it is between, such as "Mira → Oren". */
export function endsOf({ fromId, toId, points }: Connection, people: Person[]): string {
  const [from, to] = [fromId, toId].map((id) => people.find((person) => person.id === id)?.name ?? '');
  return points ? `${from} → ${to}` : `${from} and ${to}`;
}

/** Connections as rows of a list. One with a hidden end only says what it is. */
export function ConnectionRows({ connections, people }: { connections: Connection[]; people: Person[] }) {
  return connections.map((connection) => (
    <LinkRow
      key={connection.id}
      label={connection.fromId ? endsOf(connection, people) : describeConnection(connection)}
      about={connection.fromId ? describeConnection(connection) : undefined}
      onPress={() => openRead({ id: connection.gameId, connection: connection.id })}
    />
  ));
}

type OfProps = { gameId: string; personId: string; isRevealed: boolean };

/** What one character is to the others, for their own page. Nothing while there is nobody else. */
export function ConnectionsOf({ gameId, personId, isRevealed }: OfProps) {
  const people = usePeople(gameId);
  const all = useConnections(gameId, isRevealed ? personId : undefined);
  if (!people || !all || people.length < 2) return null;
  const mine = all.filter((connection) => touches(connection, personId));
  return (
    <Panel label="Connections" note={mine.length > 0 ? String(mine.length) : undefined}>
      <ConnectionRows connections={mine} people={people} />
      <Button label="+ Connection" kind="quiet" onPress={() => writeConnection(gameId, { from: personId })} />
    </Panel>
  );
}

/** The board of a game, small. Nothing until someone is on it. */
export function BoardBox({ gameId }: { gameId: string }) {
  const people = usePeople(gameId);
  const board = useBoard(gameId);
  const connections = useConnections(gameId);
  if (!people || !board || !connections || board.cards.length === 0) return null;
  const count = connections.filter(({ fromId }) => fromId).length;
  const words = count > 0 ? `${count} ${count === 1 ? 'connection' : 'connections'}` : 'No connections yet';
  return (
    <Panel label="Board">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open the board, ${words}`}
        onPress={() => openBoard(gameId)}
        style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <BoardPeek cards={showCards(board.cards, people)} connections={connections} height={190} />
        <AppText variant="small" style={{ paddingTop: 8 }}>
          {words}
        </AppText>
      </Pressable>
      <Button label="See it as a list" kind="quiet" onPress={() => openConnections(gameId)} />
    </Panel>
  );
}
