/** Rating and review. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { DayField } from '@/components/writing/day-field';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { RatingInput } from '@/components/library/rating-input';
import { Screen } from '@/components/page/screen';
import { useCancel } from '@/components/page/use-cancel';
import { readDay } from '@/domain/basics/day-words';
import { parsePercent, parseReview } from '@/domain/games/game';
import {
  longestPartName,
  hasPart,
  parseParts,
  partsToOffer,
  readPart,
  type PartRating,
} from '@/domain/games/review';
import type { Rating } from '@/domain/games/score';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useGame, useGames } from '@/state/records';
import { space } from '@/theme';

type Draft = {
  story: string;
  overall: string;
  review: string;
  hidesProgress: boolean;
  finishedOn: string;
  /** Parts of the game with a rating of their own, null until it is given. */
  parts: { name: string; rating: Rating | null }[];
};

/** The form for how far the player got and what they thought of the game. */
export default function RatingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { games } = useJournal();
  const game = useGame(id);
  const all = useGames();
  const draft = useDraft<Draft>(`rating/${id}`);
  const close = () => leaveToGame(id);
  const cancel = useCancel(draft, close);
  if (!game || !all || draft.saved === undefined) return <Screen />;

  const text = (value: number | null) => (value === null ? '' : String(value));
  const start = {
    story: text(game.story),
    overall: text(game.overall),
    review: game.review ?? '',
    hidesProgress: game.hidesProgress,
    finishedOn: game.finishedOn ?? '',
    parts: game.partRatings.map(({ name, ...rating }) => ({ name, rating })),
  };
  return (
    <RatingForm
      title={game.title}
      others={all.map(({ partRatings }) => partRatings)}
      // An older build may have saved a draft with fewer fields, or with stars for the parts.
      start={{
        ...start,
        ...draft.saved,
        ...(draft.saved?.parts && {
          parts: draft.saved.parts.map(({ name, rating, ...older }) => ({
            name,
            rating: rating ?? readPart({ name, ...older }),
          })),
        }),
      }}
      onDraft={draft.keep}
      onCancel={cancel}
      onSave={async ({ story, overall, review, hidesProgress, finishedOn, parts }) => {
        await games.setStatus(id, {
          story: parsePercent(story, 'Story'),
          overall: parsePercent(overall, 'Overall'),
          review: parseReview(review),
          partRatings: parseParts(parts),
          hidesProgress,
          finishedOn: readDay(finishedOn, { coarse: true }),
        });
        await draft.clear();
        close();
      }}
    />
  );
}

type Props = {
  title: string;
  /** Parts rated on every game, to offer the same names. */
  others: PartRating[][];
  start: Draft;
  onDraft: (draft: Draft) => void;
  onCancel: () => void;
  onSave: (draft: Draft) => Promise<void>;
};

/** The form itself. Numbers stay text until they are saved, so "7." can be typed on the way to "7.5". */
function RatingForm({ title, others, start, onDraft, onCancel, onSave }: Props) {
  const [draft, setDraft] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  function change(part: Partial<Draft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }
  const percent = (name: 'story' | 'overall', label: string) => (
    <Field
      label={label}
      placeholder="Leave empty if you don't know"
      keyboardType="decimal-pad"
      value={draft[name]}
      onChangeText={(value) => change({ [name]: value })}
    />
  );
  return (
    <FormScreen
      title={title}
      onCancel={onCancel}
      save={{ problem, disabled: saving, onPress: () => run(() => onSave(draft)) }}>
      <Panel main label="Progress and rating">
        {percent('story', 'Story (%)')}
        {percent('overall', 'Overall (%)')}
        <AppText variant="small">You can finish the story and still have plenty left.</AppText>
        <Chips>
          <Chip
            role="checkbox"
            label="Hide how far I am"
            selected={draft.hidesProgress}
            onPress={() => change({ hidesProgress: !draft.hidesProgress })}
          />
        </Chips>
        <DayField
          label="Finished on"
          coarse
          none="No day"
          value={draft.finishedOn}
          onChange={(finishedOn) => change({ finishedOn })}
        />
        <Field
          label="Review"
          autoCorrect
          autoCapitalize="sentences"
          lines={5}
          value={draft.review}
          onChangeText={(review) => change({ review })}
        />
        <PartFields others={others} parts={draft.parts} onChange={(parts) => change({ parts })} />
        <Problem text={problem} />
        <Button label="Save" disabled={saving} onPress={() => run(() => onSave(draft))} />
      </Panel>
    </FormScreen>
  );
}

type Parts = Draft['parts'];

/** Ratings for parts of the game, named by the player. Closed until they want it. */
function PartFields({
  others,
  parts,
  onChange,
}: {
  others: PartRating[][];
  parts: Parts;
  onChange: (parts: Parts) => void;
}) {
  const [isOpen, setIsOpen] = useState(parts.length > 0);
  const [typed, setTyped] = useState('');
  if (!isOpen) return <Button label="Rate parts of it" kind="quiet" onPress={() => setIsOpen(true)} />;
  const name = typed.replace(/\s+/g, ' ').trim();
  const add = (part: string) => {
    if (!hasPart(parts, part)) onChange([...parts, { name: part, rating: null }]);
  };
  return (
    <View style={styles.parts}>
      <AppText variant="small">Parts of it</AppText>
      {parts.map((part) => (
        <View key={part.name}>
          <AppText>{part.name}</AppText>
          <RatingInput
            about={part.name}
            value={part.rating}
            onChange={(rating) =>
              onChange(parts.map((other) => (other.name === part.name ? { ...other, rating } : other)))
            }
          />
        </View>
      ))}
      <Chips>
        {partsToOffer(others, parts).map((offer) => (
          <Chip
            key={offer}
            role="checkbox"
            label={`+ ${offer}`}
            selected={false}
            onPress={() => add(offer)}
          />
        ))}
      </Chips>
      <Field
        label="Something else"
        placeholder="Such as Bosses"
        autoCapitalize="sentences"
        maxLength={longestPartName}
        value={typed}
        onChangeText={setTyped}
      />
      {name !== '' && (
        <Button
          label={`Add ${name}`}
          kind="quiet"
          onPress={() => {
            add(name);
            setTyped('');
          }}
        />
      )}
      <AppText variant="small">Clear a rating to take the part out.</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  parts: { gap: space.sm },
  part: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space.sm,
  },
});
