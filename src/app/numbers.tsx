/** Your year: play time and games, month by month. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { BarList } from '@/components/ui/bar-list';
import { BoxPage } from '@/components/page/box-page';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Fact } from '@/components/ui/fact';
import { openGame } from '@/components/library/game-card';
import { useGameMenu } from '@/components/library/game-menu';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useShowMore } from '@/components/ui/use-show-more';
import { PlayedCovers, YearRow } from '@/components/library/year-games';
import { filterGames } from '@/domain/games/library';
import { addUp } from '@/domain/games/numbers';
import { describePlayTime } from '@/domain/sessions/session';
import {
  averageStars,
  countBeaten,
  countGames,
  monthKey,
  monthName,
  monthsWithGames,
  type PlayedYears,
} from '@/domain/games/year';
import { useJournal } from '@/state/journal-context';
import { useYearChoices } from '@/state/preferences';
import { useGames, usePlayedDays, usePlayedYears, useSampleGame } from '@/state/records';
import { useToday } from '@/state/today';
import { space } from '@/theme';

/** The year to start on: this one, or the newest with games in it. Null when there is none. */
const firstYear = (years: PlayedYears, now: number) =>
  years.has(now) ? now : ([...years.keys()].at(0) ?? null);

/** The games of a year, month by month or as a list, and what the whole journal adds up to. */
export default function YearsScreen() {
  const params = useLocalSearchParams<{ year?: string }>();
  const { settings } = useJournal();
  const played = usePlayedYears();
  const thisYear = useToday().getFullYear();
  const choices = useYearChoices();
  /** Null is all time. */
  const [picked, setPicked] = useState<number | null | undefined>(Number(params.year) || undefined);
  if (!played || !choices) return <Screen />;

  const { years } = played;
  // A year whose last game was taken out has nothing to show.
  const year = picked === undefined || (picked && !years.has(picked)) ? firstYear(years, thisYear) : picked;
  const { isList } = choices;
  const top = (
    <>
      <BackLink onPress={() => leavePage('/more')} />
      <View style={styles.head}>
        <AppText variant="screenTitle" style={styles.title}>
          Your year
        </AppText>
        <Button
          label="+ Game"
          accessibilityLabel={`Add a game you played in ${year ?? thisYear}`}
          kind="quiet"
          small
          onPress={() => router.push({ pathname: '/year-add', params: { year: String(year ?? thisYear) } })}
        />
      </View>
      <View style={styles.choices}>
        <View style={styles.pick}>
          <Dropdown
            label="Show"
            options={[
              ...[...years].map(([each, { length }]) => ({
                id: String(each),
                label: String(each),
                count: length,
              })),
              { id: '', label: 'All time' },
            ]}
            value={year === null ? '' : String(year)}
            onChange={(next) => setPicked(next ? Number(next) : null)}
          />
        </View>
        {year !== null && (
          <Button
            label={isList ? 'Months' : 'List'}
            accessibilityLabel={isList ? 'Show the months' : 'Show one list'}
            kind="quiet"
            small
            onPress={() => settings.set('yearView', isList ? 'months' : 'list')}
          />
        )}
      </View>
    </>
  );
  return year === null ? (
    <AllTime top={top} years={years} onYear={setPicked} />
  ) : (
    // A box left at full size belongs to its own year.
    <OneYear key={year} top={top} year={year} years={years} isList={isList} />
  );
}

/** Lines of a label and its number. */
function Facts({ facts }: { facts: [label: string, value: string][] }) {
  return (
    <View style={styles.facts}>
      {facts.map(([label, value]) => (
        <View key={label} style={facts.length > 3 ? styles.half : styles.third}>
          <Fact label={label} value={value} />
        </View>
      ))}
    </View>
  );
}

const describeUnknown = (count: number) =>
  count === 1
    ? "One session has no time written down, so it isn't counted."
    : `${count} sessions have no time written down, so they aren't counted.`;

/** The time in a year or in all. It only shows to someone who keeps time. */
function useTime(year: number | null) {
  const games = useGames();
  const days = usePlayedDays();
  const sample = useSampleGame();
  const cut = useShowMore(8);
  if (!games || !days || sample === undefined) return undefined;
  const real = games.filter(({ id }) => id !== sample?.id);
  const own = real.length > 0 ? real : games;
  const time = addUp(own, days.spent, days.finishes, year);
  const top = cut(time.most);
  const spent = time.when.filter(({ minutes }) => minutes > 0);
  return {
    ...time,
    games: filterGames(own, 'all'),
    beaten: filterGames(own, 'all').filter(({ id }) => days.beaten.includes(id)).length,
    box:
      time.minutes > 0 || time.unknown > 0 ? (
        <Panel
          label="Time played"
          note={time.minutes > 0 ? describePlayTime(time.minutes) : undefined}
          list={spent.length}>
          {spent.length > 0 && <BarList bars={spent} />}
          {time.undated > 0 && (
            <AppText variant="small">
              {`${describePlayTime(time.undated)} more has no date, because you filled it in as a total.`}
            </AppText>
          )}
          {time.unknown > 0 && <AppText variant="small">{describeUnknown(time.unknown)}</AppText>}
        </Panel>
      ) : null,
    most:
      time.most.length > 0 ? (
        <Panel label="Most played" list={top.shown.length}>
          <BarList bars={top.shown} onPress={({ key }) => openGame(key)} />
          {top.moreLabel && <Button label={top.moreLabel} kind="quiet" onPress={top.showMore} />}
        </Panel>
      ) : null,
  };
}

type YearProps = { top: React.ReactNode; year: number; years: PlayedYears; isList: boolean };

/** The games of one year, by month or as a list, with the time played. */
function OneYear({ top, year, years, isList }: YearProps) {
  const menu = useGameMenu({ year });
  const time = useTime(year);
  const cut = useShowMore(30);
  const list = years.get(year) ?? [];
  if (!time) return <Screen />;
  const stars = averageStars(list);
  const months = monthsWithGames(list);
  const unsure = list.filter(({ isUnsure }) => isUnsure);
  const rows = cut(list);
  const boxOf = (month: number) => monthKey(year, month);
  const names: Record<string, string> = {
    ...(isList && { list: `Games in ${year}` }),
    ...Object.fromEntries(isList ? [] : months.map(({ month }) => [boxOf(month), monthName(month)] as const)),
    ...(!isList && unsure.length > 0 && { unsure: 'Not sure when' }),
    time: 'Time played',
    most: 'Most played',
  };
  // Each box under the name it has in `names`, because the player can move and shut them.
  const boxes: Record<string, React.ReactNode> = {
    list: (
      <Panel label={`Games in ${year}`} note={String(list.length)} fills={false}>
        <View>
          {rows.shown.map((each) => (
            <YearRow
              key={each.game.id}
              played={each}
              year={year}
              minutes={time.of(each.game.id)}
              onMenu={() => menu.open(each.game)}
            />
          ))}
        </View>
        {rows.moreLabel && <Button label={rows.moreLabel} kind="quiet" onPress={rows.showMore} />}
      </Panel>
    ),
    ...Object.fromEntries(
      months.map(({ month, games }) => [
        boxOf(month),
        <Panel key={month} label={monthName(month)} note={countGames(games.length)} fills={false}>
          <PlayedCovers
            games={games.map(({ game, beatenIn }) => ({
              game,
              isBeaten: beatenIn.includes(month),
              minutes: time.of(game.id, month),
            }))}
            onMenu={menu.open}
          />
          {time.when[month - 1].minutes > 0 && (
            <AppText variant="small">{`${describePlayTime(time.when[month - 1].minutes)} played`}</AppText>
          )}
        </Panel>,
      ]),
    ),
    unsure: (
      <Panel label="Not sure when" note={countGames(unsure.length)} fills={false}>
        <PlayedCovers games={unsure} onMenu={menu.open} />
      </Panel>
    ),
    time: time.box,
    most: time.most,
  };
  return (
    <>
      <BoxPage
        name={`year.${year}`}
        boxes={names}
        top={
          <>
            {top}
            <Facts
              facts={[
                ['Played', countGames(list.length)],
                ['Beaten', String(countBeaten(list))],
                ...(stars === null ? [] : [['Average', `${stars} stars`] satisfies [string, string]]),
                ...(time.minutes > 0
                  ? [['Time played', describePlayTime(time.minutes)] satisfies [string, string]]
                  : []),
              ]}
            />
            <Button
              label={`Look back on ${year}`}
              kind="quiet"
              onPress={() => router.push({ pathname: '/year', params: { year: String(year) } })}
            />
            {menu.failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
          </>
        }
        bottom={
          <AppText variant="small">
            {isList
              ? 'Wrong month? Tap the three dots on a game.'
              : 'Wrong month? Tap List, then the three dots on a game. Holding a cover works too.'}
          </AppText>
        }>
        {boxes}
      </BoxPage>
      {menu.menu}
    </>
  );
}

/** All years together. Tapping one opens it. */
function AllTime({
  top,
  years,
  onYear,
}: {
  top: React.ReactNode;
  years: PlayedYears;
  onYear: (year: number) => void;
}) {
  const time = useTime(null);
  if (!time) return <Screen />;
  return (
    <BoxPage
      name="year.all"
      boxes={{ years: 'Every year', time: 'Time played', most: 'Most played' }}
      top={
        <>
          {top}
          <Facts
            facts={[
              ['Games in all', String(time.games.length)],
              ['Beaten', String(time.beaten)],
              ...(time.minutes > 0
                ? [['Time played', describePlayTime(time.minutes)] satisfies [string, string]]
                : []),
            ]}
          />
          {years.size === 0 && (
            <AppText tone="textMuted">
              The games you play show up here by themselves, month by month. Tap + Game for one you played
              before.
            </AppText>
          )}
        </>
      }>
      {{
        years:
          years.size > 0 ? (
            <Panel label="Every year" list={years.size}>
              <View>
                {[...years].map(([year, list]) => (
                  <LinkRow
                    key={year}
                    label={String(year)}
                    value={[countGames(list.length), countBeaten(list) > 0 && `${countBeaten(list)} beaten`]
                      .filter(Boolean)
                      .join(', ')}
                    onPress={() => onYear(year)}
                  />
                ))}
              </View>
            </Panel>
          ) : null,
        time: time.box,
        most: time.most,
      }}
    </BoxPage>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  title: { flexShrink: 1 },
  choices: { flexDirection: 'row', gap: space.sm },
  pick: { flex: 1, flexDirection: 'row' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  third: { flexGrow: 1, flexBasis: '28%' },
  half: { flexGrow: 1, flexBasis: '45%' },
});
