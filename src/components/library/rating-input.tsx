/** Gives a rating, with stars or as a number. */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ValidationError } from '@/domain/basics/errors';
import {
  describeStars,
  numberIn,
  parseRating,
  makeRating,
  scales,
  starsOf,
  type Rating,
  type Scale,
} from '@/domain/games/score';
import { useJournal } from '@/state/journal-context';
import { useRatingScale } from '@/state/preferences';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Field } from '@/components/writing/field';
import { Problem } from '@/components/page/form-screen';
import { Stars } from './stars';

type Props = {
  value: Rating | null;
  onChange: (rating: Rating | null) => void;
  /** What it is for, when there is more than one on a page. */
  about?: string;
  /** For a form with a Save of its own: what is typed and not saved yet, or null. */
  onTyping?: (typing: Typing | null) => void;
};

/** What is being typed and the scale that was picked for it. */
export type Typing = { typed: string; picked: Scale };

const options = (Object.keys(scales) as Scale[]).map((id) => ({ id, label: scales[id] }));

/** By then a save is done, or it failed and the old rating comes back. */
const saveTakes = 1000;

/** A rating, or what is wrong with it. */
const read = (typed: string, scale: Scale) => {
  try {
    return { rating: parseRating(typed, scale), problem: null };
  } catch (error) {
    if (error instanceof ValidationError) return { rating: null, problem: error.message };
    throw error;
  }
};

/** Stars to tap, with words beside them. A tap on the words lets the rating be typed, in any scale. */
export function RatingInput({ value: saved, onChange, about, onTyping }: Props) {
  const { settings } = useJournal();
  const last = useRatingScale() ?? 'stars';
  // Taps come faster than saves, and each one has to count from the last.
  const [early, setEarly] = useState<{ value: Rating | null } | null>(null);
  /** Null while nothing is being typed. */
  const [draft, setDraft] = useState<Typing | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!early) return;
    const timer = setTimeout(() => setEarly(null), saveTakes);
    return () => clearTimeout(timer);
  }, [early]);

  const value = early ? early.value : saved;
  const found = draft && read(draft.typed, draft.picked);
  // The stars fill along with what is typed.
  const shown = found ? found.rating : value;
  const change = (next: Rating | null) => {
    setDraft(null);
    onTyping?.(null);
    setEarly({ value: next });
    onChange(next);
  };
  const write = (next: Typing | null) => {
    setDraft(next);
    onTyping?.(next);
    setProblem(null);
  };
  const open = () => {
    const picked = value?.as ?? last;
    write({ typed: value ? String(numberIn(value.score, picked)) : '', picked });
  };
  const pick = (picked: Scale) => {
    if (!draft) return;
    // The number stays, unless it is too high for this scale. Then the rating stays, and 87 becomes 4.35.
    const [number = ''] = /^[\d.,]*/.exec(draft.typed.trim()) ?? [];
    const fits = read(number, picked).rating?.as === picked;
    const typed = fits || !found?.rating ? number : String(numberIn(found.rating.score, picked));
    write({ typed, picked });
  };
  const save = () => {
    if (!found) return;
    if (found.problem) return setProblem(found.problem);
    const as = found.rating?.as;
    // Only for the next time, and forgetting it costs one tap.
    if (as && as !== last) settings.set('ratingScale', as).catch(() => undefined);
    change(found.rating);
  };
  const words = found?.problem ? '...' : shown ? describeStars(shown) : 'Not rated';
  return (
    <View style={styles.all}>
      <View style={styles.line}>
        <Stars
          value={shown && starsOf(shown)}
          about={about}
          onChange={(stars) => change(stars === null ? null : makeRating(stars, 'stars'))}
        />
        {draft ? (
          <AppText variant="small" accessibilityLiveRegion="polite">
            {words}
          </AppText>
        ) : (
          <Button
            label={words}
            kind="quiet"
            small
            accessibilityLabel={[about, `Type a rating, now ${words.toLowerCase()}`]
              .filter(Boolean)
              .join(', ')}
            onPress={open}
          />
        )}
      </View>
      {!draft && value && !about && (
        <AppText variant="small">Tap the same star again for a half, then to clear.</AppText>
      )}
      {draft && (
        <>
          <View style={styles.typing}>
            <View style={styles.number}>
              <Field
                label={about ? `Rating for ${about}` : 'Your rating'}
                placeholder="Such as 4.5"
                keyboardType="numbers-and-punctuation"
                returnKeyType="done"
                submitBehavior="submit"
                autoFocus
                selectTextOnFocus
                maxLength={20}
                value={draft.typed}
                onChangeText={(typed) => write({ ...draft, typed })}
                onSubmitEditing={save}
              />
            </View>
            <View style={styles.scale}>
              <Dropdown
                label="Scale"
                // It moves along with 4/10, 87% or a number that is too high for the one picked.
                value={found?.rating?.as ?? draft.picked}
                options={options}
                onChange={pick}
              />
            </View>
          </View>
          <Problem text={problem} />
          <View style={styles.answers}>
            <Button label="Never mind" kind="quiet" small onPress={() => write(null)} />
            <Button label="Save rating" small onPress={save} />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space.sm },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap', // On a narrow page with large text, the words go under the stars.
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  typing: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: space.sm },
  number: { flexGrow: 1, flexBasis: 110 },
  scale: { flexGrow: 1 },
  answers: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm },
});
