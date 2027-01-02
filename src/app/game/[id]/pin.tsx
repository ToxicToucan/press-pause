/** Says what a new pin stands for. */

import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips, SideChips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { LinkRow } from '@/components/ui/link-row';
import { describePin, PinGlyph } from '@/components/maps/map-pin';
import { MapPeek } from '@/components/maps/map-view';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { withSpots } from '@/components/journal/may-help';
import { openMap, openRead } from '@/components/journal/game-routes';
import { blankEntry } from '@/domain/journal/entry';
import { findGroups, groupOf, type FindGroup } from '@/domain/journal/note-categories';
import { parseSpot, type GameMap, type PinTarget, type Spot } from '@/domain/maps/map';
import { toWords } from '@/domain/writing/markdown';
import { fileAs } from '@/domain/writing/memo';
import { fold, namesOf } from '@/domain/world/person';
import { useDraft } from '@/state/drafts';
import { fileCharacter, filePlace } from '@/components/journal/filing';
import { rememberDroppedPin } from '@/state/last-map';
import { useJournal } from '@/state/journal-context';
import { useEntries, useGame, useMaps, usePeople, usePlaces, useRevealed } from '@/state/records';
import { space } from '@/theme';

type Kind = 'place' | 'person' | FindGroup;

/** What something new can be. */
const kinds: [Kind, string][] = [
  ['person', 'Character'],
  ['item', findGroups.item.label],
  ['place', 'Place'],
  ['mystery', findGroups.mystery.label],
  ['puzzle', findGroups.puzzle.label],
  ['code', findGroups.code.label],
  ['power', findGroups.power.label],
];

/** The headings over what is in the journal, in this order. */
const shelves = {
  person: 'Characters',
  item: findGroups.item.plural,
  place: 'Places',
  mystery: findGroups.mystery.plural,
  puzzle: findGroups.puzzle.plural,
  code: findGroups.code.plural,
  power: findGroups.power.plural,
  todo: 'To-dos',
  note: 'Notes',
};
type Shelf = keyof typeof shelves;

/** `text` is what is looked for, and then the name of something new. No kind makes it a note. */
type Draft = { text: string; kind: Kind | null; isNew: boolean };

/** Says what a new pin stands for: something new, or something already in the journal. */
export default function PinScreen() {
  const {
    id,
    map: mapId,
    x,
    y,
    floor,
  } = useLocalSearchParams<{
    id: string;
    map: string;
    x: string;
    y: string;
    floor?: string;
  }>();
  const game = useGame(id);
  const maps = useMaps(id);
  const saved = maps?.find((item) => item.id === mapId);
  // The map can be open while it is hidden, and it was just on the screen.
  const map = useRevealed('map', saved).record;
  const draft = useDraft<Draft>(`pin/${mapId}`);
  const close = () => leavePage(() => openMap(id, mapId));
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
          at={parseSpot({ x: Number(x) || 0, y: Number(y) || 0, floor: Number(floor ?? 1) })}
          start={draft.saved ?? { text: '', kind: null, isNew: false }}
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

/** Of each kind, until the player picks one of them. */
const mostShown = 4;

/** Asks what a new pin is about: something that is in the journal, or something new that is written here. */
function PinForm({ map, at, start, onDraft, onDone }: Props) {
  const { gameId, id: mapId } = map;
  const journal = useJournal();
  const places = usePlaces(gameId);
  const people = usePeople(gameId);
  const entries = useEntries(gameId);
  const offerUndo = useUndo();
  const { saving, problem, run, clearProblem } = useSave();
  const [{ text, kind, isNew }, setDraft] = useState<Draft>(() => ({
    text: start.text,
    // An older draft can have a kind that is called something else now.
    kind: kinds.some(([id]) => id === start.kind) ? start.kind : null,
    isNew: Boolean(start.isNew),
  }));
  const [shelf, setShelf] = useState<Shelf | null>(null);
  /** Kept when the pin itself fails, so trying again doesn't write the same thing twice. */
  const written = useRef<{ target: PinTarget; undo: () => Promise<unknown>; from: string } | null>(null);
  if (!places || !people || !entries) return null;

  function change(part: Partial<Draft>) {
    const next = { text, kind, isNew, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }

  // What is hidden isn't offered, because its name says nothing and its spot might.
  // Everything that can be pinned, in one list, with the words it can be found by.
  const known: { target: PinTarget; shelf: Shelf; words: string[] }[] = [
    ...people
      .filter(({ hidden }) => !hidden.includes('name') && !hidden.includes('place'))
      .map((person) => ({
        target: { kind: 'person', id: person.id } as const,
        shelf: 'person' as const,
        words: namesOf(person),
      })),
    ...places
      .filter(({ hidden }) => !hidden.includes('name'))
      .map(({ id, name }) => ({
        target: { kind: 'place', id } as const,
        shelf: 'place' as const,
        words: [name],
      })),
    ...entries
      .filter(({ hidden, parentId }) => !parentId && !hidden.includes('text') && !hidden.includes('place'))
      .map((entry) => ({
        target: { kind: 'entry', id: entry.id } as const,
        shelf: entry.kind === 'todo' ? ('todo' as const) : (groupOf(entry) ?? ('note' as const)),
        words: [toWords(entry.text)],
      })),
  ];
  const isPinned = ({ kind: what, id }: PinTarget) =>
    map.pins.some(({ target }) => target.kind === what && target.id === id);
  const offered = known.filter(({ target }) => !isPinned(target));
  const matches = offered.filter(({ words }) => words.some((word) => fold(word).includes(fold(text))));
  const world = { places, people, entries };

  const finish = async (target: PinTarget, label: string, undo?: () => Promise<unknown>) => {
    const pin = await journal.maps.addPin(mapId, at, target);
    rememberDroppedPin(mapId, pin);
    // Only for something new. What was in the journal already said so when it was written.
    const isNote = undo && target.kind === 'entry';
    const said = `Pinned “${label}”`;
    offerUndo(
      isNote ? await withSpots(said, journal, gameId, [target.id]) : said,
      async () => {
        await journal.maps.removePin(pin);
        await undo?.();
      },
      isNote ? { open: () => openRead({ id: gameId, entry: target.id }) } : undefined,
    );
    await onDone();
  };

  // Something new is first written into the journal, as a place, a character or a note.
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
      ...fileAs(kind ?? 'note', []),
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

  // With nothing to pick from, the list would only be in the way.
  if (isNew || offered.length === 0) {
    return (
      <Panel main label="Something new">
        <MapPeek map={map} at={at} icon={kind ?? 'notes'} height={140} />
        <Field
          label="What is it?"
          placeholder="Door with a moon on it"
          autoCorrect
          autoCapitalize="sentences"
          value={text}
          onChangeText={(next) => change({ text: next })}
        />
        <View style={{ gap: space.xs }}>
          <AppText variant="small">Kind, if you like</AppText>
          <Chips>
            {kinds.map(([id, label]) => (
              <Chip
                key={id}
                role="checkbox"
                label={label}
                selected={id === kind}
                onPress={() => change({ kind: id === kind ? null : id })}
              />
            ))}
          </Chips>
        </View>
        <Problem text={problem} />
        <Button
          label="Drop the pin"
          disabled={saving}
          why={!text.trim() && 'Give it a name first.'}
          onPress={save}
        />
        {offered.length > 0 && (
          <Button label="Back to the list" kind="quiet" onPress={() => change({ isNew: false })} />
        )}
      </Panel>
    );
  }

  const filled = (Object.keys(shelves) as Shelf[]).flatMap((id) => {
    const all = matches.filter((item) => item.shelf === id);
    return all.length > 0 ? [{ id, all }] : [];
  });
  // Typing can empty the kind that was picked, and then all of them show again.
  const only = filled.some(({ id }) => id === shelf) ? shelf : null;
  return (
    <Panel main label="What's here?">
      <Field
        label="Find in your journal"
        finds
        value={text}
        onChangeText={(next) => change({ text: next })}
        autoCorrect={false}
      />
      {filled.length > 1 && (
        <SideChips accessibilityRole="radiogroup">
          <Chip role="radio" label="All" selected={!only} onPress={() => setShelf(null)} />
          {filled.map(({ id, all }) => (
            <Chip
              key={id}
              role="radio"
              label={`${shelves[id]} ${all.length}`}
              selected={only === id}
              onPress={() => setShelf(id)}
            />
          ))}
        </SideChips>
      )}
      <Problem text={problem} />
      {filled.length === 0 && <AppText>Nothing in your journal has that name yet.</AppText>}
      {filled
        .filter(({ id }) => !only || id === only)
        .map(({ id, all }) => (
          <View key={id}>
            <AppText variant="small">{shelves[id]}</AppText>
            {all.slice(0, only ? undefined : mostShown).map(({ target }) => {
              const facts = describePin(target, world);
              if (!facts) return null;
              return (
                <LinkRow
                  key={target.id}
                  label={facts.label}
                  about={facts.about}
                  picture={<PinGlyph icon={facts.icon} />}
                  onPress={() => run(() => finish(target, facts.label))}
                />
              );
            })}
            {!only && all.length > mostShown && (
              <Button
                label={`Show all ${all.length}`}
                accessibilityLabel={`Show all ${all.length} ${shelves[id]}`}
                kind="quiet"
                small
                onPress={() => setShelf(id)}
              />
            )}
          </View>
        ))}
      <Button label="+ Something new" onPress={() => change({ isNew: true })} />
    </Panel>
  );
}
