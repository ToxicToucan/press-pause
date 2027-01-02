/** The form for a connection. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, SaveBelow, useSave } from '@/components/page/form-screen';
import { HiddenGate, HideButton } from '@/components/journal/spoilers';
import { Panel } from '@/components/page/panel';
import { PickField } from '@/components/writing/pick-field';
import { Screen } from '@/components/page/screen';
import { SwitchRow } from '@/components/ui/switch-row';
import { useUndo } from '@/components/ui/undo';
import { useCancel } from '@/components/page/use-cancel';
import { openConnections } from '@/components/journal/game-routes';
import {
  blankConnection,
  certainties,
  connectionKinds,
  stringColors,
  twinOf,
  wordsOf,
  type Certainty,
  type Connection,
  type ConnectionDetails,
  type ConnectionKind,
  type StringColor,
} from '@/domain/world/connection';
import type { Entry } from '@/domain/journal/entry';
import { titleOf } from '@/domain/writing/markdown';
import { searchPeople, type Person } from '@/domain/world/person';
import { recordStep } from '@/state/board-history';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useConnections, useEntries, useGame, usePeople, useRevealed } from '@/state/records';
import { space } from '@/theme';

type Params = { id: string; connection?: string; from?: string; to?: string; board?: string };

/** What two characters are to each other. The same page for the board and the list. */
export default function ConnectionScreen() {
  const { id, connection: connectionId, from = '', to = '', board } = useLocalSearchParams<Params>();
  const { connections: journal } = useJournal();
  const game = useGame(id);
  const people = usePeople(id);
  const entries = useEntries(id);
  const all = useConnections(id);
  const saved = all?.find((item) => item.id === connectionId);
  const revealed = useRevealed('connection', saved);
  const { record: connection } = revealed;
  // From the board there is no message with Undo, because the board has Undo buttons of its own.
  const showUndo = useUndo();
  const offerUndo: typeof showUndo = (...undo) => !board && showUndo(...undo);
  const draft = useDraft<ConnectionDetails>(['connection', id, connectionId ?? `${from}+${to}`].join('/'));
  const close = () => leavePage(() => openConnections(id));
  const cancel = useCancel(draft, close);
  if (!game || !people || !entries || !all || draft.saved === undefined) return <Screen />;

  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return (
      <HiddenGate title={game.title} kind="connection" record={saved} revealed={revealed} onCancel={close} />
    );
  }
  if (saved && !connection) return <Screen />;
  if (connectionId && !saved) {
    return (
      <FormScreen title={game.title} onCancel={close}>
        <AppText variant="screenTitle">This connection isn&apos;t in your journal</AppText>
      </FormScreen>
    );
  }

  return (
    <ConnectionForm
      heading={game.title}
      saved={saved && connection ? connection : null}
      start={{ ...blankConnection, fromId: from, toId: to, ...connection, ...draft.saved }}
      people={people}
      entries={entries}
      others={all.filter((other) => other.id !== connectionId)}
      onDraft={draft.keep}
      onCancel={cancel}
      onSave={async (written) => {
        if (connection) {
          const before = await journal.edit(connection.id, written);
          const undo = recordStep(id, {
            undo: () => journal.edit(connection.id, before),
            redo: () => journal.edit(connection.id, written),
          });
          offerUndo('Changed the connection', undo);
        } else {
          const { id: added, added: cards } = await journal.add(id, written);
          const undo = recordStep(id, {
            undo: async () => {
              await journal.remove(added);
              await journal.removeCards(id, cards);
            },
            redo: async () => {
              await journal.restore(added);
              await journal.addCards(id, cards, { x: 0, y: 0 });
            },
          });
          offerUndo('Connected them', undo);
        }
        await draft.clear();
        close();
      }}
      onDelete={async () => {
        if (!connection) return;
        await journal.remove(connection.id);
        const undo = recordStep(id, {
          undo: () => journal.restore(connection.id),
          redo: () => journal.remove(connection.id),
        });
        offerUndo('Deleted the connection', undo);
        await draft.clear();
        close();
      }}
    />
  );
}

type Props = {
  heading: string;
  saved: Connection | null;
  start: ConnectionDetails;
  people: Person[];
  entries: Entry[];
  others: Connection[];
  onDraft: (draft: ConnectionDetails) => void;
  onCancel: () => void;
  onSave: (written: ConnectionDetails) => Promise<void>;
  onDelete: () => Promise<void>;
};

/** Only what this page writes, so a draft never holds the record around it. */
const toDetails = (all: ConnectionDetails): ConnectionDetails => ({
  fromId: all.fromId,
  toId: all.toId,
  kind: all.kind,
  label: all.label,
  points: all.points,
  certainty: all.certainty,
  isOver: all.isOver,
  color: all.color,
  notes: all.notes,
  entryIds: all.entryIds,
});

/** The form itself: who, how, how sure, and more details one tap further in. */
function ConnectionForm(props: Props) {
  const { heading, saved, people, entries, others, onDraft, onCancel, onSave, onDelete } = props;
  const [draft, setDraft] = useState(() => toDetails(props.start));
  const [picksEnds, setPicksEnds] = useState(!draft.fromId || !draft.toId);
  const [showMore, setShowMore] = useState(saved !== null);
  const { saving, problem, run, clearProblem } = useSave();
  const { fromId, toId } = draft;

  function change(part: Partial<ConnectionDetails>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }

  const nameOf = (id: string) => people.find((person) => person.id === id)?.name ?? '';
  const [from, to] = [nameOf(fromId), nameOf(toId)];
  // The same two people can already be connected. Then the form says so.
  const hasBoth = Boolean(from && to);
  const twin = hasBoth ? twinOf(draft, others) : undefined;
  const save = () => run(() => onSave(draft));
  // Someone whose connections are hidden isn't offered: the new string would vanish at once.
  const known = people.filter(
    ({ id, hidden }) => id === fromId || id === toId || !hidden.includes('connections'),
  );
  // What is hidden about a note would show here.
  const proof = entries.filter(
    ({ id, parentId, hidden }) =>
      draft.entryIds.includes(id) || (!parentId && !hidden.includes('text') && !hidden.includes('people')),
  );

  return (
    <FormScreen
      title={heading}
      onCancel={onCancel}
      save={{ problem, disabled: saving, why: !hasBoth && 'Pick both sides first.', onPress: save }}>
      <Panel main label={saved ? 'Connection' : 'New connection'}>
        {picksEnds ? (
          <>
            <PersonPick
              label="Who"
              people={known.filter(({ id }) => id !== toId)}
              value={fromId}
              onChange={(id) => change({ fromId: id })}
            />
            <PersonPick
              label="And who"
              people={known.filter(({ id }) => id !== fromId)}
              value={toId}
              onChange={(id) => change({ toId: id })}
            />
          </>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <AppText style={{ flex: 1 }}>{draft.points ? `${from} → ${to}` : `${from} and ${to}`}</AppText>
            <Button
              label="Change"
              kind="quiet"
              small
              accessibilityLabel="Change who it is between"
              onPress={() => setPicksEnds(true)}
            />
          </View>
        )}
        <Radios
          label="What are they?"
          options={Object.entries(connectionKinds).map(([id, { label }]) => [id as ConnectionKind, label])}
          value={draft.kind}
          onChange={(kind) => change({ kind, points: connectionKinds[kind].points })}
        />
        <Field
          label="In your own words"
          placeholder={draft.kind === 'other' ? 'Owes her money' : wordsOf({ ...draft, label: null })}
          autoCorrect
          autoCapitalize="sentences"
          value={draft.label ?? ''}
          onChangeText={(label) => change({ label })}
        />
        <Radios
          label="How sure are you?"
          options={Object.entries(certainties) as [Certainty, string][]}
          value={draft.certainty}
          onChange={(certainty) => change({ certainty })}
        />
        {twin && (
          <AppText variant="small">
            {`You already wrote “${wordsOf(twin)}” between these two. Saving adds another string.`}
          </AppText>
        )}
        <Problem text={problem} />
        <Button label="Save" disabled={saving} why={!hasBoth && 'Pick both sides first.'} onPress={save} />
      </Panel>

      {showMore ? (
        <Panel label="Details">
          {hasBoth && (
            <Radios
              label="Arrow"
              options={[
                ['none', 'No arrow'],
                ['on', `${from} → ${to}`],
                ['back', `${to} → ${from}`],
              ]}
              value={draft.points ? 'on' : 'none'}
              onChange={(way) =>
                change(
                  way === 'back' ? { fromId: toId, toId: fromId, points: true } : { points: way === 'on' },
                )
              }
            />
          )}
          <SwitchRow label="Not true anymore" on={draft.isOver} onChange={(isOver) => change({ isOver })} />
          <Radios
            label="Color of the string"
            options={[
              ['auto', 'By what they are'],
              ...(Object.entries(stringColors) as [StringColor, string][]),
            ]}
            value={draft.color ?? 'auto'}
            onChange={(color) => change({ color: color === 'auto' ? null : color })}
          />
          <PickField
            label="What shows it"
            add="+ Note that shows it"
            options={proof.map(({ id, text }) => ({ id, name: titleOf(text) }))}
            picked={draft.entryIds}
            onChange={(entryIds) => change({ entryIds })}
          />
          <Field
            label="Notes"
            autoCorrect
            autoCapitalize="sentences"
            lines={3}
            value={draft.notes ?? ''}
            onChangeText={(notes) => change({ notes })}
          />
          <SaveBelow
            problem={problem}
            disabled={saving}
            why={!hasBoth && 'Pick both sides first.'}
            onPress={save}
          />
        </Panel>
      ) : (
        <Button label="Add an arrow, proof and more" kind="quiet" onPress={() => setShowMore(true)} />
      )}
      {saved && (
        <>
          <HideButton kind="connection" record={saved} />
          <Button
            label="Delete connection"
            kind="quiet"
            accessibilityHint="The characters and notes stay in your journal."
            onPress={() => run(onDelete)}
          />
        </>
      )}
    </FormScreen>
  );
}

type RadiosProps<T extends string> = {
  label: string;
  options: [T, string][];
  value: T;
  onChange: (value: T) => void;
};

/** A row of choices of which exactly one is picked. */
function Radios<T extends string>({ label, options, value, onChange }: RadiosProps<T>) {
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="small">{label}</AppText>
      <Chips accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map(([id, words]) => (
          <Chip key={id} role="radio" label={words} selected={id === value} onPress={() => onChange(id)} />
        ))}
      </Chips>
    </View>
  );
}

const mostShown = 8;

/** Picks a character. With only a few they are all in sight, and with many there is a box to search them. */
function PersonPick({
  label,
  people,
  value,
  onChange,
}: {
  label: string;
  people: Person[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [typed, setTyped] = useState('');
  const picked = people.filter(({ id }) => id === value);
  const matches = searchPeople(people, typed).filter(({ id }) => id !== value);
  return (
    <View style={{ gap: space.sm }}>
      {people.length > mostShown ? (
        <Field label={label} placeholder="Type a name to find them" value={typed} onChangeText={setTyped} />
      ) : (
        <AppText variant="small">{label}</AppText>
      )}
      <Chips accessibilityRole="radiogroup" accessibilityLabel={label}>
        {[...picked, ...matches.slice(0, mostShown)].map(({ id, name }) => (
          <Chip
            key={id}
            role="radio"
            label={name}
            accessibilityLabel={`${label}: ${name}`}
            selected={id === value}
            onPress={() => {
              onChange(id);
              setTyped('');
            }}
          />
        ))}
      </Chips>
    </View>
  );
}
