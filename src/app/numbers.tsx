import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { BarList } from '@/components/bar-list';
import { Button } from '@/components/button';
import { Dropdown } from '@/components/dropdown';
import { Fact } from '@/components/fact';
import { openGame } from '@/components/game-card';
import { LinkRow } from '@/components/link-row';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useMore } from '@/components/use-more';
import { formatDate } from '@/domain/dates';
import { filterGames } from '@/domain/library';
import { addUp, yearsIn } from '@/domain/numbers';
import { describePlayTime } from '@/domain/session';
import { useGames, usePlayedDays, useSampleGame } from '@/state/journal-provider';
import { space } from '@/theme';

/** What the journal adds up to. Everything is counted from what the player saved. */
export default function NumbersScreen() {
  const games = useGames();
  const days = usePlayedDays();
  const sample = useSampleGame();
  const [year, setYear] = useState<number | null>(null);
  const cutMost = useMore(8);
  const cutFinished = useMore(8);
  if (!games || !days || sample === undefined) return <Screen />;

  const years = yearsIn(days.spent, days.finishes);
  const { minutes, most, played, when, undated, unknown, finished } = addUp(
    games,
    days.spent,
    days.finishes,
    year,
  );
  const top = cutMost(most);
  const done = cutFinished(finished);
  const beaten = filterGames(games, 'all').filter(({ id }) => days.beaten.includes(id)).length;
  // The made-up game never gets into the picture, so a year with nothing else has none.
  const isMine = ({ gameId }: { gameId: string }) => gameId !== sample?.id;
  const mine = yearsIn(days.spent.filter(isMine), days.finishes.filter(isMine));
  const picture = year === null ? mine.at(0) : mine.find((each) => each === year);
  const isEmpty = minutes === 0 && finished.length === 0;

  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Your numbers</AppText>
      {years.length > 0 && (
        <View style={styles.pick}>
          <Dropdown
            label="From"
            options={[
              { id: '', label: 'All time' },
              ...years.map((each) => ({ id: String(each), label: String(each) })),
            ]}
            value={year === null ? '' : String(year)}
            onChange={(next) => setYear(next ? Number(next) : null)}
          />
        </View>
      )}

      <Panel main label={year === null ? 'All time' : String(year)}>
        <View style={styles.facts}>
          <View style={styles.fact}>
            <Fact label="Played" value={minutes > 0 ? describePlayTime(minutes) : 'No time yet'} />
          </View>
          <View style={styles.fact}>
            <Fact label="Games played" value={String(played)} />
          </View>
          {year === null ? (
            <>
              <View style={styles.fact}>
                <Fact label="In your library" value={String(filterGames(games, 'all').length)} />
              </View>
              <View style={styles.fact}>
                <Fact label="Beaten" value={String(beaten)} />
              </View>
            </>
          ) : (
            <View style={styles.fact}>
              <Fact label="Finished" value={String(finished.length)} />
            </View>
          )}
        </View>
        {isEmpty && (
          <AppText tone="textMuted">
            Tap Let&apos;s play! on a game, or write down how long you played, and it adds up here.
          </AppText>
        )}
        {unknown > 0 && (
          <AppText variant="small">
            {unknown === 1
              ? "One session has no time written down, so it isn't counted."
              : `${unknown} sessions have no time written down, so they aren't counted.`}
          </AppText>
        )}
      </Panel>

      {picture !== undefined && (
        <Button
          label={`Make a picture of ${picture}`}
          kind="quiet"
          onPress={() => router.push({ pathname: '/year', params: { year: String(picture) } })}
        />
      )}

      {most.length > 0 && (
        <Panel label="Most played">
          <BarList bars={top.shown} onPress={({ key }) => openGame(key)} />
          {top.moreLabel && <Button label={top.moreLabel} kind="quiet" onPress={top.showMore} />}
        </Panel>
      )}

      {when.some((bar) => bar.minutes > 0) && (
        <Panel label={year === null ? 'By year' : 'By month'}>
          <BarList bars={when} />
          {undated > 0 && (
            <AppText variant="small">
              {`${describePlayTime(undated)} more has no date, because you filled it in as a total.`}
            </AppText>
          )}
        </Panel>
      )}

      {finished.length > 0 && (
        <Panel label="Finished" note={String(finished.length)}>
          <View>
            {done.shown.map(({ game, day }) => (
              <LinkRow
                key={`${game.id} ${day}`}
                label={game.title}
                about={formatDate(day)}
                onPress={() => openGame(game.id)}
              />
            ))}
          </View>
          {done.moreLabel && <Button label={done.moreLabel} kind="quiet" onPress={done.showMore} />}
        </Panel>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pick: { flexDirection: 'row' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: space.md },
  // Two to a row, or more where they fit, so the numbers line up.
  fact: { flexGrow: 1, flexBasis: '45%' },
});
