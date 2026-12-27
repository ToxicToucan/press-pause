import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { Stars } from '@/components/stars';
import { backTo } from '@/components/world-links';
import { today } from '@/domain/dates';
import { describeStars, parseFinished, parsePercent, parseReview } from '@/domain/game';
import { longestPartName, hasPart, parseParts, partsToOffer, type PartRating } from '@/domain/review';
import { useDraft } from '@/state/drafts';
import { useGame, useGames, useJournal } from '@/state/journal-provider';
import { space } from '@/theme';

type Draft = {
  story: string;
  overall: string;
  review: string;
  hidesProgress: boolean;
  finishedOn: string;
  /** Parts of the game with stars of their own, null until they are given. */
  parts: { name: string; stars: number | null }[];
};

export default function RatingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { games } = useJournal();
  const game = useGame(id);
  const all = useGames();
  const draft = useDraft<Draft>(`rating/${id}`);
  const close = () => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }));
  if (!game || !all || draft.saved === undefined) return <Screen />;

  const text = (value: number | null) => (value === null ? '' : String(value));
  const start = {
    story: text(game.story),
    overall: text(game.overall),
    review: game.review ?? '',
    hidesProgress: game.hidesProgress,
    finishedOn: game.finishedOn ?? '',
    parts: game.partStars,
  };
  return (
    <RatingForm
      title={game.title}
      others={all.map(({ partStars }) => partStars)}
      // An older build may have saved a draft with fewer parts.
      start={{ ...start, ...draft.saved }}
      onDraft={draft.keep}
      onCancel={() => {
        void draft.clear();
        close();
      }}
      onSave={async ({ story, overall, review, hidesProgress, finishedOn, parts }) => {
        await games.setStatus(id, {
          story: parsePercent(story),
          overall: parsePercent(overall),
          review: parseReview(review),
          partStars: parseParts(parts),
          hidesProgress,
          finishedOn: parseFinished(finishedOn),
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
        <Field
          label="Finished on"
          placeholder={today()}
          keyboardType="numbers-and-punctuation"
          value={draft.finishedOn}
          onChangeText={(finishedOn) => change({ finishedOn })}
        />
        {!draft.finishedOn && (
          <Chips>
            <Chip
              role="checkbox"
              label="Finished today"
              selected={false}
              onPress={() => change({ finishedOn: today() })}
            />
          </Chips>
        )}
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

/** Stars for parts of the game, named by the player. Closed until they want it. */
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
    if (!hasPart(parts, part)) onChange([...parts, { name: part, stars: null }]);
  };
  return (
    <View style={styles.parts}>
      <AppText variant="small">Parts of it</AppText>
      {parts.map((part) => (
        <View key={part.name}>
          <AppText>{part.name}</AppText>
          <View style={styles.part}>
            <Stars
              about={part.name}
              value={part.stars}
              onChange={(stars) =>
                onChange(parts.map((other) => (other.name === part.name ? { ...other, stars } : other)))
              }
            />
            <AppText variant="small">{part.stars === null ? 'Not rated' : describeStars(part.stars)}</AppText>
          </View>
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
      <AppText variant="small">Clear the stars to take a part out.</AppText>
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
