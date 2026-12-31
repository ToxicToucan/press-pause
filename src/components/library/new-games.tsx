/** Picks which games of a list come into the journal. */

import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { foldName } from '@/domain/world/place';
import { wasPlayed, type NewGame } from '@/domain/files/spreadsheet';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { CheckRow } from '@/components/ui/check-row';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { useShowMore } from '@/components/ui/use-show-more';

const shownAtFirst = 20;

type Props = {
  games: NewGame[];
  picked: ReadonlySet<NewGame>;
  onPick: (games: ReadonlySet<NewGame>) => void;
};

/** The new games in a list. A whole Steam library is a lot, so the player picks which ones come in. */
export function NewGames({ games, picked, onPick }: Props) {
  const [typed, setTyped] = useState('');
  const more = useShowMore(shownAtFirst);
  const words = foldName(typed);
  const found = words ? games.filter(({ values }) => foldName(values.title).includes(words)) : games;
  const { shown, moreLabel, showMore } = more(found);
  const played = games.filter(wasPlayed);
  // Quick ways to pick many. A group that would be the same as "All" or empty isn't offered.
  const groups = [
    { label: 'All', some: games },
    ...(played.length > 0 && played.length < games.length
      ? [
          { label: 'Played', some: played },
          {
            label: 'Not played yet',
            some: games.filter((game) => !wasPlayed(game)),
          },
        ]
      : []),
    { label: 'None', some: [] },
  ];
  const isPicked = (some: NewGame[]) => some.length === picked.size && some.every((game) => picked.has(game));
  const toggle = (game: NewGame) => {
    const next = new Set(picked);
    if (!next.delete(game)) next.add(game);
    onPick(next);
  };
  return (
    <View style={{ gap: space.sm }}>
      <AppText bold accessibilityLiveRegion="polite">
        {`New games to bring in: ${picked.size} of ${games.length}`}
      </AppText>
      {games.length > 1 && (
        <Chips accessibilityRole="radiogroup">
          {groups.map(({ label, some }) => (
            <Chip
              key={label}
              role="radio"
              label={some.length > 0 ? `${label} (${some.length})` : label}
              selected={isPicked(some)}
              onPress={() => onPick(new Set(some))}
            />
          ))}
        </Chips>
      )}
      {games.length > shownAtFirst && (
        <Field
          label="Find a game in this list"
          finds
          hideLabel
          placeholder="Find a game in this list"
          autoCorrect={false}
          clearButtonMode="while-editing"
          value={typed}
          onChangeText={setTyped}
        />
      )}
      {found.length === 0 && <AppText variant="small">No game in this list has that in its name.</AppText>}
      <View>
        {shown.map((game) => {
          const { values, copies } = game;
          const hours = values.hours && `${values.hours} ${values.hours === 1 ? 'hour' : 'hours'}`;
          return (
            <CheckRow
              key={values.title}
              label={values.title}
              about={
                [values.platform, ...copies.map(({ platform }) => platform), hours]
                  .filter(Boolean)
                  .join(' · ') || undefined
              }
              checked={picked.has(game)}
              onPress={() => toggle(game)}
            />
          );
        })}
      </View>
      {moreLabel && (
        <Pressable
          accessibilityRole="button"
          onPress={showMore}
          style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <AppText tone="link">{moreLabel}</AppText>
        </Pressable>
      )}
    </View>
  );
}
