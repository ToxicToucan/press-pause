/** Adds a game to a year. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { inTitleOrder } from '@/domain/basics/order';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useShowMore } from '@/components/ui/use-show-more';
import { fold } from '@/domain/world/person';
import { describeGameYear } from '@/domain/games/year';
import { useJournal } from '@/state/journal-context';
import { useGames, usePlayedYears } from '@/state/records';

/** Picks a game that was played in a year. One that isn't in the journal yet needs only a title. */
export default function YearAddScreen() {
  const params = useLocalSearchParams<{ year?: string }>();
  const year = Number(params.year) || new Date().getFullYear();
  const journal = useJournal();
  const games = useGames();
  const played = usePlayedYears();
  const [typed, setTyped] = useState('');
  const cut = useShowMore(20);
  const { saving, problem, run, clearProblem } = useSave();
  if (!games || !played) return <Screen />;

  const name = typed.trim();
  const found = games
    .filter(({ title }) => fold(title).includes(fold(name)))
    .sort((a, b) => inTitleOrder(a.title, b.title));
  const rows = cut(found);
  // A name that isn't in the library can be added right here.
  const isNew = name !== '' && !found.some(({ title }) => fold(title) === fold(name));
  const inYear = new Map(played.years.get(year)?.map((each) => [each.game.id, each]));
  const pick = (id: string) =>
    router.replace({ pathname: '/game/[id]/months', params: { id, year: String(year) } });
  return (
    <FormScreen title={String(year)} onCancel={() => leavePage('/numbers')}>
      <Panel main label={`Played in ${year}`}>
        <Field
          label="Game"
          placeholder="Type to find it or add it"
          autoCapitalize="words"
          value={typed}
          onChangeText={(text) => {
            setTyped(text);
            clearProblem();
          }}
        />
        {isNew && (
          <Button
            label={`Add ${name}`}
            disabled={saving}
            onPress={() => run(async () => pick((await journal.games.add({ title: name })).id))}
          />
        )}
        <Problem text={problem} />
        {games.length === 0 && !name && (
          <AppText tone="textMuted">Your journal has no games yet. A title is all it takes.</AppText>
        )}
        <View>
          {rows.shown.map(({ id, title }) => {
            const already = inYear.get(id);
            return (
              <LinkRow
                key={id}
                label={title}
                about={already && describeGameYear(already, year)}
                onPress={() => pick(id)}
              />
            );
          })}
        </View>
        {rows.moreLabel && <Button label={rows.moreLabel} kind="quiet" onPress={rows.showMore} />}
      </Panel>
    </FormScreen>
  );
}
