/** The board of who knows who. */

import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Pressable, StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import {
  BoardView,
  cardStep,
  showCards,
  SmallButton,
  type Picked,
  type ShownCard,
} from '@/components/people-board/board-view';
import { Button } from '@/components/ui/button';
import { CanvasBar } from '@/components/maps/canvas-bar';
import { Chip, Chips } from '@/components/ui/chip';
import { endsOf } from '@/components/people-board/connections';
import { Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { StillSheet } from '@/components/page/still-sheet';
import { TrashBin, useBin } from '@/components/touch/trash-bin';
import {
  openConnections,
  openPeople,
  openPerson,
  openRead,
  writeConnection,
  writePerson,
} from '@/components/journal/game-routes';
import {
  cardSize,
  fitBoard,
  toScreen,
  type Board,
  type BoardSpot,
  type BoardView as Where,
} from '@/domain/world/board';
import { describeConnection, type Connection } from '@/domain/world/connection';
import { toWords } from '@/domain/writing/markdown';
import { personKinds, type Person } from '@/domain/world/person';
import type { Size } from '@/domain/pictures/picture';
import { recordStep, useBoardHistory } from '@/state/board-history';
import { useJournal } from '@/state/journal-context';
import { useBoard, useConnections, useEntries, useGame, usePeople } from '@/state/records';
import { space, useStyles, type Theme } from '@/theme';
import { maxReadingWidth, useLayout, useScreenInsets } from '@/theme/layout';

/** The board of who knows who. This reads what is on it, and `BoardPage` shows it. */
export default function BoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = useGame(id);
  const board = useBoard(id);
  const people = usePeople(id);
  const connections = useConnections(id);
  if (game === null) {
    return (
      <Screen>
        <BackLink onPress={() => leavePage(() => openPeople(id))} />
        <AppText variant="screenTitle">This game isn&apos;t in your journal</AppText>
      </Screen>
    );
  }
  if (!game || !board || !people || !connections) return <Screen />;
  return <BoardPage gameId={id} board={board} people={people} connections={connections} />;
}

/** What the player is in the middle of. The window at the bottom goes by it. */
type Doing = { kind: 'adding' } | { kind: 'connecting' | 'moving'; id: string };

type Props = { gameId: string; board: Board; people: Person[]; connections: Connection[] };

/** The board with its cards and strings, and the window for whatever was tapped. */
function BoardPage({ gameId, board, people, connections }: Props) {
  const { connections: journal } = useJournal();
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  const { inClockStrip } = useLayout();
  const { problem, run } = useSave();
  const history = useBoardHistory(gameId);
  const bin = useBin();
  // Which part of the board is in sight. Without one it shows everything, and keeps doing so as cards are
  // added.
  const [view, setView] = useState<Where | undefined>(board.view ?? undefined);
  const [box, setBox] = useState<Size | null>(null);
  const [picked, setPicked] = useState<(Picked & { isLow: boolean }) | null>(null);
  const [doing, setDoing] = useState<Doing | null>(null);

  // Where it is now is where it opens next time.
  const latest = useRef(view);
  useEffect(() => {
    latest.current = view;
    if (!view || view === board.view) return;
    const timer = setTimeout(() => void journal.setView(gameId, view).catch(() => undefined), 500);
    return () => clearTimeout(timer);
  }, [view, board.view, journal, gameId]);
  useEffect(
    () => () => {
      if (latest.current) void journal.setView(gameId, latest.current).catch(() => undefined);
    },
    [journal, gameId],
  );

  const cards = showCards(board.cards, people);
  const waiting = people.filter(({ id }) => !cards.some(({ personId }) => personId === id));
  const cardOf = (id: string) => cards.find(({ personId }) => personId === id);
  // What was tapped is kept as an ID, so it is looked up here, and is nothing once it is off the board.
  const picks = picked?.kind === 'card' ? cardOf(picked.id) : undefined;
  const string = picked?.kind === 'string' ? connections.find(({ id }) => id === picked.id) : undefined;
  const actor = doing && 'id' in doing ? cardOf(doing.id) : undefined;

  const stop = () => {
    setDoing(null);
    setPicked(null);
  };

  // Each change on the board also writes down how to take it back, for the Undo and Redo buttons.
  const addCards = (ids: string[]) =>
    run(async () => {
      const near = view ?? { x: 0, y: 0 };
      const added = await journal.addCards(gameId, ids, near);
      if (added.length === 0) return;
      recordStep(gameId, {
        undo: () => journal.removeCards(gameId, added),
        redo: () => journal.addCards(gameId, added, near),
      });
      // So the new ones are in view, wherever there was room.
      if (ids.length > 1 || cards.length === 0) setView(undefined);
      if (waiting.length <= added.length) setDoing(null);
    });

  const moveCard = async (id: string, to: BoardSpot) => {
    const from = cardOf(id);
    if (!from) return;
    // The rest stays put, also when the board was showing everything.
    if (!view && box) setView(fitBoard(cards, box));
    await run(async () => {
      await journal.moveCard(gameId, id, to);
      recordStep(gameId, {
        undo: () => journal.moveCard(gameId, id, from),
        redo: () => journal.moveCard(gameId, id, to),
      });
    });
  };

  const takeOff = (card: ShownCard) =>
    run(async () => {
      await journal.removeCards(gameId, [card.personId]);
      stop();
      recordStep(gameId, {
        undo: () => journal.moveCard(gameId, card.personId, card),
        redo: () => journal.removeCards(gameId, [card.personId]),
      });
    });

  const cut = (connection: Connection) =>
    run(async () => {
      await journal.remove(connection.id);
      stop();
      recordStep(gameId, {
        undo: () => journal.restore(connection.id),
        redo: () => journal.remove(connection.id),
      });
    });

  const connect = (from: string, to: string) => {
    stop();
    writeConnection(gameId, { from, to, board: 'yes' });
  };

  // While connecting, a tap on a card is the answer to "with whom?". Otherwise it picks the card.
  const onPick = (next: Picked | null, isLow: boolean) => {
    if (doing?.kind === 'connecting' && next?.kind === 'card') {
      if (next.id !== doing.id) connect(doing.id, next.id);
      return;
    }
    if (doing?.kind !== 'connecting') setDoing(null);
    setPicked(next && { ...next, isLow });
  };

  const shown = box && (view ?? fitBoard(cards, box));
  // A window must not cover the card it is about, so for a card in the lower half it goes to the top.
  const isLow =
    actor && box && shown
      ? toScreen(shown, box, actor).y + (cardSize.height / 2) * shown.zoom > box.height / 2 + 40
      : (picked?.isLow ?? false);

  // What is in the window now. Only one of these shows, and the first that fits wins.
  const body = (() => {
    if (doing?.kind === 'adding' || cards.length === 0) {
      return (
        <Tray
          waiting={waiting}
          isEmpty={cards.length === 0}
          gameId={gameId}
          onAdd={(ids) => void addCards(ids)}
          onClose={() => setDoing(null)}
        />
      );
    }
    if (doing?.kind === 'connecting' && actor) {
      return (
        <Panel main label={`Connect ${actor.person.name}`}>
          <AppText>
            Tap who they are connected to. You can also drag from the small square under a card.
          </AppText>
          <Button label="Cancel" kind="quiet" small onPress={stop} />
        </Panel>
      );
    }
    if (doing?.kind === 'moving' && actor) {
      // Moves the card one step. When that takes it out of sight, the board follows.
      const go = (x: number, y: number) => {
        const to = { x: actor.x + x * cardStep, y: actor.y + y * cardStep };
        void moveCard(actor.personId, to);
        if (!box || !shown) return;
        const at = toScreen(shown, box, to);
        const isOut = at.x < 0 || at.y < 0 || at.x > box.width || at.y > box.height;
        if (isOut) setView({ ...to, zoom: shown.zoom });
      };
      return (
        <Panel main label={`Move ${actor.person.name}`}>
          <View style={styles.row}>
            {(
              [
                ['←', 'Move left', -1, 0],
                ['↑', 'Move up', 0, -1],
                ['↓', 'Move down', 0, 1],
                ['→', 'Move right', 1, 0],
              ] as const
            ).map(([label, says, x, y]) => (
              <View key={says} style={styles.fill}>
                <Button label={label} kind="quiet" small accessibilityLabel={says} onPress={() => go(x, y)} />
              </View>
            ))}
          </View>
          <Button label="Done" small onPress={() => setDoing(null)} />
        </Panel>
      );
    }
    if (picks) {
      const { person, personId } = picks;
      return (
        <Panel main label={personKinds[person.kind]}>
          <View>
            <AppText numberOfLines={2}>{person.name}</AppText>
            {person.status && (
              <AppText variant="small" numberOfLines={2}>
                {person.status}
              </AppText>
            )}
          </View>
          <View style={styles.row}>
            <View style={styles.fill}>
              <Button
                label="Connect"
                small
                accessibilityLabel={`Connect ${person.name} to someone`}
                onPress={() => setDoing({ kind: 'connecting', id: personId })}
              />
            </View>
            <View style={styles.fill}>
              <Button
                label="Open"
                kind="quiet"
                small
                accessibilityLabel={`Open ${person.name}`}
                onPress={() => openPerson(gameId, personId)}
              />
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.fill}>
              <Button
                label="Move"
                kind="quiet"
                small
                accessibilityHint="With buttons instead of dragging."
                onPress={() => setDoing({ kind: 'moving', id: personId })}
              />
            </View>
            <View style={styles.fill}>
              <Button
                label="Take off"
                kind="quiet"
                small
                accessibilityHint="Only the card goes. They and their connections stay in your journal."
                onPress={() => void takeOff(picks)}
              />
            </View>
            <View style={styles.fill}>
              <Button label="Close" kind="quiet" small onPress={stop} />
            </View>
          </View>
        </Panel>
      );
    }
    if (string) {
      return (
        <StringWindow connection={string} people={people} onDelete={() => void cut(string)} onClose={stop} />
      );
    }
    if (cards.length > 1 && !connections.some(({ fromId }) => fromId)) {
      return (
        <Panel label="No strings yet">
          <AppText>Drag from the small square under a card to someone else, or tap it.</AppText>
        </Panel>
      );
    }
    return null;
  })();

  return (
    <View style={[styles.page, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      {/* Dragging sideways must not go back. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <StillSheet />
      <CanvasBar
        title={
          <AppText variant="cardTitle" numberOfLines={1} style={inClockStrip && styles.fill}>
            Board
          </AppText>
        }
        onBack={() => leavePage(() => openPeople(gameId))}>
        <Button
          label="List"
          kind="quiet"
          small
          accessibilityLabel="See it as a list"
          onPress={() => openConnections(gameId)}
        />
        <Button
          label="+ Card"
          small
          disabled={doing?.kind === 'adding' || cards.length === 0}
          onPress={() => {
            setPicked(null);
            setDoing({ kind: 'adding' });
          }}
        />
      </CanvasBar>
      <View style={styles.fill}>
        <BoardView
          cards={cards}
          connections={connections}
          view={view}
          onView={setView}
          onBox={setBox}
          picked={actor ? { kind: 'card', id: actor.personId } : picked}
          onPick={onPick}
          onMove={moveCard}
          onTakeOff={async (personId) => {
            const card = cardOf(personId);
            if (card) await takeOff(card);
          }}
          bin={bin}
          onConnect={connect}
          onStart={(id) => {
            setPicked(null);
            setDoing({ kind: 'connecting', id });
          }}
        />
        <View style={styles.history}>
          <SmallButton label="Undo" disabled={!history.canUndo} onPress={() => void run(history.undo)} />
          <SmallButton label="Redo" disabled={!history.canRedo} onPress={() => void run(history.redo)} />
        </View>
        {(body || problem) && (
          <View pointerEvents="box-none" style={[styles.window, isLow && body ? styles.top : styles.bottom]}>
            {problem ? (
              <Panel label="That didn't work">
                <Problem text={problem} />
              </Panel>
            ) : (
              body
            )}
          </View>
        )}
      </View>
      <TrashBin bin={bin} />
    </View>
  );
}

type TrayProps = {
  waiting: Person[];
  isEmpty: boolean;
  gameId: string;
  onAdd: (ids: string[]) => void;
  onClose: () => void;
};

/** Everyone who isn't on the board yet. */
function Tray({ waiting, isEmpty, gameId, onAdd, onClose }: TrayProps) {
  const styles = useStyles(makeStyles);
  return (
    <Panel main label={isEmpty ? 'An empty board' : 'Add a card'}>
      <AppText>
        {waiting.length > 0
          ? isEmpty
            ? 'Put your characters on it, then draw strings between them.'
            : 'Tap who to add.'
          : isEmpty
            ? 'Add a character first. Then draw strings between them.'
            : 'Everyone is on the board.'}
      </AppText>
      {waiting.length > 0 && (
        <ScrollView style={styles.tray} keyboardShouldPersistTaps="handled">
          <Chips>
            {waiting.map(({ id, name }) => (
              <Chip
                key={id}
                role="checkbox"
                label={name}
                accessibilityLabel={`Put ${name} on the board`}
                selected={false}
                onPress={() => onAdd([id])}
              />
            ))}
          </Chips>
        </ScrollView>
      )}
      <View style={styles.row}>
        {waiting.length > 1 && (
          <View style={styles.fill}>
            <Button
              label="Everyone"
              small
              accessibilityLabel="Put everyone on the board"
              onPress={() => onAdd(waiting.map(({ id }) => id))}
            />
          </View>
        )}
        <View style={styles.fill}>
          <Button label="Someone new" kind="quiet" small onPress={() => writePerson(gameId)} />
        </View>
        {!isEmpty && (
          <View style={styles.fill}>
            <Button label="Done" kind="quiet" small onPress={onClose} />
          </View>
        )}
      </View>
    </Panel>
  );
}

type StringProps = {
  connection: Connection;
  people: Person[];
  onDelete: () => void;
  onClose: () => void;
};

/** What a string says in full, and what shows it. */
function StringWindow({ connection, people, onDelete, onClose }: StringProps) {
  const styles = useStyles(makeStyles);
  const entries = useEntries(connection.gameId) ?? [];
  const proof = entries.filter(({ id }) => connection.entryIds.includes(id));
  return (
    <Panel main label={describeConnection(connection)}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens it to read or hear all of it"
        onPress={() =>
          openRead({
            id: connection.gameId,
            connection: connection.id,
            board: 'yes',
          })
        }
        style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <AppText numberOfLines={2}>{endsOf(connection, people)}</AppText>
        {connection.notes && (
          <AppText variant="small" numberOfLines={3}>
            {toWords(connection.notes)}
          </AppText>
        )}
        {proof.slice(0, 2).map(({ id, text }) => (
          <AppText key={id} variant="small" numberOfLines={1}>
            {`Because: ${text}`}
          </AppText>
        ))}
        {proof.length > 2 && <AppText variant="small">{`and ${proof.length - 2} more`}</AppText>}
      </Pressable>
      <View style={styles.row}>
        <View style={styles.fill}>
          <Button
            label="Edit"
            small
            accessibilityLabel="Edit the connection"
            onPress={() => writeConnection(connection.gameId, { connection: connection.id, board: 'yes' })}
          />
        </View>
        <View style={styles.fill}>
          <Button
            label="Delete"
            kind="quiet"
            small
            accessibilityLabel="Delete the connection"
            accessibilityHint="Only the string goes. The characters and notes stay."
            onPress={onDelete}
          />
        </View>
        <View style={styles.fill}>
          <Button label="Close" kind="quiet" small onPress={onClose} />
        </View>
      </View>
    </Panel>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.background },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    fill: { flex: 1 },
    history: {
      position: 'absolute',
      left: space.sm,
      top: space.sm,
      flexDirection: 'row',
      gap: space.sm,
      zIndex: 2,
    },
    window: { position: 'absolute', left: space.md, right: space.md, maxWidth: maxReadingWidth, zIndex: 3 },
    top: { top: space.md },
    bottom: { bottom: space.lg },
    tray: { maxHeight: 132 },
  });
