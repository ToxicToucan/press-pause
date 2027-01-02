/** Picks what goes into a script. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { inOrder } from '@/domain/basics/order';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { Chip, SideChips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Thumbnail } from '@/components/pictures/photo-list';
import { Screen } from '@/components/page/screen';
import { useShowMore } from '@/components/ui/use-show-more';
import { openTab } from '@/components/journal/game-routes';
import { describeDay, formatDate } from '@/domain/basics/dates';
import { nameOfKind } from '@/domain/journal/note-categories';
import { titleOf, toWords } from '@/domain/writing/markdown';
import { fold, personKinds } from '@/domain/world/person';
import { photoCode } from '@/domain/pictures/picture';
import { placePath } from '@/domain/world/place';
import { thoughtKinds } from '@/domain/games/review';
import { isUneventful, sessionTexts } from '@/domain/sessions/session';
import { useJournal } from '@/state/journal-context';
import {
  useEntries,
  useGame,
  useOwnTabs,
  usePeople,
  usePhotos,
  usePlaces,
  useScript,
  useSessions,
  useThoughts,
} from '@/state/records';
import { useToday } from '@/state/today';
import type { NoteRef } from '@/storage/scripts';

const groups = {
  notes: 'Notes',
  thoughts: 'Thoughts',
  sessions: 'Sessions',
  photos: 'Photos',
  people: 'Characters',
  places: 'Places',
} as const;
type Group = keyof typeof groups;

type Choice = NoteRef & {
  group: Group;
  label: string;
  about: string;
  pictureId?: string;
  /** Everything that finds it. */
  words: string;
};

const keyOf = ({ source, sourceId }: NoteRef) => `${source}/${sourceId}`;
const shownAtFirst = 20;
const searchFrom = 8;

/** Everything in this playthrough that a script could use. Hidden parts are out of it already. */
function useChoices(id: string): Choice[] | null {
  const game = useGame(id);
  const entries = useEntries(id);
  const tabs = useOwnTabs(id);
  const thoughts = useThoughts(id);
  const now = useToday();
  const sessions = useSessions(id);
  const photos = usePhotos(id);
  const people = usePeople(id);
  const places = usePlaces(id);
  if (!game || !entries || !tabs || !thoughts || !sessions || !photos || !people || !places) return null;
  const review: Choice[] = game.review
    ? [
        {
          group: 'thoughts',
          source: 'game',
          sourceId: id,
          label: titleOf(game.review),
          about: 'Your review',
          words: game.review,
        },
      ]
    : [];
  return [
    ...entries
      .filter(({ parentId }) => !parentId)
      .sort((a, b) => inOrder(b.createdAt, a.createdAt))
      .map((entry): Choice => ({
        group: 'notes',
        source: 'entry',
        sourceId: entry.id,
        label: entry.discoveryType === 'code' ? entry.text : titleOf(entry.text),
        about: `${nameOfKind(entry, tabs)}, ${describeDay(entry.createdAt, now).toLowerCase()}`,
        words: [entry.text, entry.details].filter(Boolean).join(' '),
      })),
    ...review,
    ...[...thoughts].reverse().map((thought): Choice => ({
      group: 'thoughts',
      source: 'review',
      sourceId: thought.id,
      label: titleOf(thought.text),
      about: `${thoughtKinds[thought.kind]}, ${formatDate(thought.day)}`,
      words: thought.text,
    })),
    ...sessions.flatMap((session): Choice[] => {
      const said = (['notes', 'accomplished', 'doing', 'place', 'nextStep', 'saveSlot'] as const).flatMap(
        (part) => session[part] ?? [],
      );
      if (said.length === 0 || isUneventful(session)) return [];
      return [
        {
          group: 'sessions',
          source: 'session',
          sourceId: session.id,
          label: titleOf(said[0]),
          about: `Session, ${describeDay(session.playedAt, now).toLowerCase()}`,
          words: sessionTexts.map((part) => session[part] ?? '').join(' '),
        },
      ];
    }),
    ...photos.map((photo, index): Choice => ({
      group: 'photos',
      source: 'photo',
      sourceId: photo.id,
      label: photo.description ? titleOf(photo.description) : `Photo ${index + 1}`,
      about: 'Photo',
      pictureId: photo.pictureId,
      words: photo.description ?? 'photo',
    })),
    ...people.map((person): Choice => ({
      group: 'people',
      source: 'person',
      sourceId: person.id,
      label: person.name,
      about: personKinds[person.kind],
      words: [person.name, person.description, person.notes].filter(Boolean).join(' '),
    })),
    ...places.map((place): Choice => ({
      group: 'places',
      source: 'place',
      sourceId: place.id,
      label: placePath(place.id, places) ?? place.name,
      about: 'Place',
      words: [place.name, place.notes].filter(Boolean).join(' '),
    })),
  ];
}

/** Picks things from the journal for one part of the script, or to save for later. */
export default function ScriptAddScreen() {
  const { id, part: partId } = useLocalSearchParams<{ id: string; part?: string }>();
  const { scripts } = useJournal();
  const game = useGame(id);
  const page = useScript(id, partId);
  const every = useChoices(id);
  const { saving, problem, run } = useSave();
  const [picked, setPicked] = useState<string[]>([]);
  const [group, setGroup] = useState<Group | null>(null);
  const [typed, setTyped] = useState('');
  const cut = useShowMore(shownAtFirst);
  const close = () => leavePage(() => openTab(id, 'script'));
  if (!game || !page || !every) return <Screen />;

  const part = page.script?.parts.find((one) => one.id === partId);
  // What is there already has nothing to pick.
  const there = new Set(page.notes.filter((note) => !part || note.partId === part.id).map(keyOf));
  const choices = every.filter((choice) => !there.has(keyOf(choice)));
  // Only groups with something in them get a button.
  const has = (one: Group) => choices.some((choice) => choice.group === one);
  const found = choices.filter(
    (choice) =>
      (!group || choice.group === group) &&
      (!typed.trim() || fold(toWords(`${choice.label} ${choice.words}`)).includes(fold(typed))),
  );
  const { shown, moreLabel, showMore } = cut(found);
  const refs = choices.filter((choice) => picked.includes(keyOf(choice)));
  const add = () =>
    void run(async () => {
      await scripts.addNotes(id, part?.id ?? null, refs);
      close();
    });
  const why = refs.length === 0 && choices.length > 0 && 'Pick something below first.';
  const disabled = saving || choices.length === 0;
  return (
    <FormScreen title={game.title} onCancel={close} save={{ problem, disabled, why, onPress: add }}>
      <AppText variant="screenTitle">{part ? `Add to ${part.title}` : 'Save for the script'}</AppText>
      <Problem text={problem} />
      <Button
        label={refs.length > 0 ? `Add ${refs.length}` : 'Add'}
        disabled={disabled}
        why={why}
        onPress={add}
      />
      <Panel
        main
        fills
        label="From your journal"
        note={refs.length > 0 ? `${refs.length} picked` : undefined}>
        {choices.length >= searchFrom && (
          <Field label="Find in your journal" finds value={typed} onChangeText={setTyped} />
        )}
        <SideChips accessibilityRole="radiogroup">
          <Chip role="radio" label="Everything" selected={!group} onPress={() => setGroup(null)} />
          {(Object.keys(groups) as Group[]).filter(has).map((one) => (
            <Chip
              key={one}
              role="radio"
              label={groups[one]}
              selected={group === one}
              onPress={() => setGroup(one)}
            />
          ))}
        </SideChips>
        {found.length === 0 && (
          <AppText tone="textMuted">
            {choices.length === 0
              ? 'Nothing left to add. What you write while you play shows up here.'
              : 'Nothing matches.'}
          </AppText>
        )}
        <View>
          {shown.map((choice) => {
            const key = keyOf(choice);
            return (
              <CheckRow
                key={key}
                label={choice.label}
                about={choice.about}
                checked={picked.includes(key)}
                picture={
                  choice.pictureId ? <Thumbnail code={photoCode(choice.pictureId)} size={48} /> : undefined
                }
                onPress={() =>
                  setPicked((now) =>
                    now.includes(key) ? now.filter((other) => other !== key) : [...now, key],
                  )
                }
              />
            );
          })}
        </View>
        {moreLabel && <Button label={moreLabel} kind="quiet" small onPress={showMore} />}
      </Panel>
    </FormScreen>
  );
}
