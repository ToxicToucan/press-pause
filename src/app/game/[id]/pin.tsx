import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { LinkRow } from '@/components/link-row';
import { describePin, type PinIcon } from '@/components/map-pin';
import { MapPeek } from '@/components/map-view';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { backTo, openMap } from '@/components/world-links';
import { blankEntry } from '@/domain/entry';
import { findGroups, type FindGroup } from '@/domain/finds';
import { parseSpot, type GameMap, type PinTarget, type Spot } from '@/domain/map';
import { fileAs } from '@/domain/memo';
import { fold, namesOf } from '@/domain/person';
import { useDraft } from '@/state/drafts';
import { fileCharacter, filePlace } from '@/state/filing';
import {
  useEntries,
  useGame,
  useJournal,
  useMaps,
  usePeople,
  usePlaces,
  useRevealed,
} from '@/state/journal-provider';

type Kind = 'note' | 'place' | 'person' | FindGroup;

const kinds: [Kind, string][] = [
  ['note', 'Note'],
  ['place', 'Place'],
  ['person', 'Character'],
  ['item', findGroups.item.label],
  ['mystery', findGroups.mystery.label],
  ['puzzle', findGroups.puzzle.label],
  ['code', findGroups.code.label],
  ['power', findGroups.power.label],
];

type Draft = { text: string; kind: Kind };

/** Says what a new pin stands for: something new, or something already in the journal. */
export default function PinScreen() {
  const { id, map: mapId, x, y } = useLocalSearchParams<{ id: string; map: string; x: string; y: string }>();
  const game = useGame(id);
  const maps = useMaps(id);
  const saved = maps?.find((item) => item.id === mapId);
  // The map can be open while it is hidden, and it was just on the screen.
  const map = useRevealed('map', saved).record;
  const draft = useDraft<Draft>(`pin/${mapId}`);
  const close = () => backTo(() => openMap(id, mapId));
  if (!game || !maps || draft.saved === undefined) return <Screen />;
  return (
    <FormScreen
      title={game.title}
      onCancel={() => {
        void draft.clear();
        close();
      }}>
      {map ? (
        <PinForm
          map={map}
          at={parseSpot({ x: Number(x) || 0, y: Number(y) || 0 })}
          start={draft.saved ?? { text: '', kind: 'note' }}
          onDraft={draft.keep}
          onDone={async () => {
            await draft.clear();
            close();
          }}
        />
      ) : (
        <AppText variant="screenTitle">This map isn&apos;t in your journal</AppText>
      )}
    </FormScreen>
  );
}

type Props = {
  map: GameMap;
  at: Spot;
  start: Draft;
  onDraft: (draft: Draft) => void;
  onDone: () => Promise<void>;
};

const mostShown = 6;

function PinForm({ map, at, start, onDraft, onDone }: Props) {
  const { gameId, id: mapId, pictureId } = map;
  const journal = useJournal();
  const places = usePlaces(gameId);
  const people = usePeople(gameId);
  const entries = useEntries(gameId);
  const offerUndo = useUndo();
  const { saving, problem, run, clearProblem } = useSave();
  const [{ text, kind }, setDraft] = useState<Draft>(() => ({
    text: start.text,
    // An older draft can have a kind that is called something else now.
    kind: kinds.some(([id]) => id === start.kind) ? start.kind : 'note',
  }));
  /** Kept when the pin itself fails, so trying again doesn't write the same thing twice. */
  const written = useRef<{ target: PinTarget; undo: () => Promise<unknown>; from: string } | null>(null);
  if (!places || !people || !entries) return null;

  function change(part: Partial<Draft>) {
    const next = { text, kind, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }

  // What is hidden isn't offered, because its name says nothing and its spot might.
  const known: { target: PinTarget; words: string[] }[] = [
    ...places
      .filter(({ hidden }) => !hidden.includes('name'))
      .map(({ id, name }) => ({ target: { kind: 'place', id } as const, words: [name] })),
    ...people
      .filter(({ hidden }) => !hidden.includes('name') && !hidden.includes('place'))
      .map((person) => ({ target: { kind: 'person', id: person.id } as const, words: namesOf(person) })),
    ...entries
      .filter(({ hidden, parentId }) => !parentId && !hidden.includes('text') && !hidden.includes('place'))
      .map(({ id, text: words }) => ({ target: { kind: 'entry', id } as const, words: [words] })),
  ];
  const isPinned = ({ kind: what, id }: PinTarget) =>
    map.pins.some(({ target }) => target.kind === what && target.id === id);
  const matches = known
    .filter(({ target, words }) => !isPinned(target) && words.some((word) => fold(word).includes(fold(text))))
    .slice(0, mostShown);
  const world = { places, people, entries };

  const finish = async (target: PinTarget, label: string, undo?: () => Promise<unknown>) => {
    const pin = await journal.maps.addPin(mapId, at, target);
    offerUndo(`Pinned “${label}”`, async () => {
      await journal.maps.removePin(pin);
      await undo?.();
    });
    await onDone();
  };

  async function write(): Promise<{ target: PinTarget; undo: () => Promise<unknown> }> {
    if (kind === 'place') {
      const { id, undo } = await filePlace(journal, gameId, { name: text, about: null });
      return { target: { kind: 'place', id }, undo };
    }
    if (kind === 'person') {
      const { id, undo } = await fileCharacter(journal, gameId, { name: text, about: null });
      return { target: { kind: 'person', id }, undo };
    }
    const { id } = await journal.entries.add({
      ...blankEntry,
      gameId,
      text,
      ...fileAs(kind, []),
    });
    return { target: { kind: 'entry', id }, undo: () => journal.entries.remove(id) };
  }

  const save = () =>
    run(async () => {
      const from = `${kind}/${text}`;
      if (written.current && written.current.from !== from) {
        await written.current.undo();
        written.current = null;
      }
      written.current ??= { ...(await write()), from };
      const { target, undo } = written.current;
      await finish(target, text.trim(), undo);
    });

  const icon: PinIcon = kind === 'note' ? 'notes' : kind;
  return (
    <>
      <Panel main label="New pin">
        <MapPeek picture={pictureId} at={at} icon={icon} height={140} />
        <Field
          label="What's here?"
          placeholder="Door with a moon on it"
          autoCorrect
          autoCapitalize="sentences"
          value={text}
          onChangeText={(next) => change({ text: next })}
        />
        <Chips accessibilityRole="radiogroup">
          {kinds.map(([id, label]) => (
            <Chip
              key={id}
              role="radio"
              label={label}
              selected={id === kind}
              onPress={() => change({ kind: id })}
            />
          ))}
        </Chips>
        <Problem text={problem} />
        <Button label="Save" disabled={saving || !text.trim()} onPress={save} />
      </Panel>
      {matches.length > 0 && (
        <Panel label="Already in your journal">
          <View>
            {matches.map(({ target }) => {
              const facts = describePin(target, world);
              if (!facts) return null;
              return (
                <LinkRow
                  key={`${target.kind}/${target.id}`}
                  label={facts.label}
                  about={[facts.what, facts.about].filter(Boolean).join(' · ')}
                  onPress={() => run(() => finish(target, facts.label))}
                />
              );
            })}
          </View>
        </Panel>
      )}
    </>
  );
}
