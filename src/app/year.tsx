/** A year to look back on, with a picture to share. */

import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { SwitchRow } from '@/components/ui/switch-row';
import { useDrawing } from '@/components/pictures/use-drawing';
import { useShowMore } from '@/components/ui/use-show-more';
import { PlayedCovers, YearFact } from '@/components/library/year-games';
import { YearCard, yearLayout } from '@/components/pictures/year-picture';
import { addUp } from '@/domain/games/numbers';
import { describePlayTime } from '@/domain/sessions/session';
import { countGames, lookBack, monthName } from '@/domain/games/year';
import { describeYearPicture, yearPicture } from '@/domain/pictures/year-picture';
import { useJournal } from '@/state/journal-context';
import { useYearLeftOut } from '@/state/preferences';
import { usePlayedDays, usePlayedYears } from '@/state/records';
import { useToday } from '@/state/today';

/** A look back at one year, with a picture of it to share. The player picks what is on the picture. */
export default function YearScreen() {
  const params = useLocalSearchParams<{ year?: string }>();
  const year = Number(params.year) || new Date().getFullYear();
  const { settings } = useJournal();
  const played = usePlayedYears();
  const now = useToday();
  const days = usePlayedDays();
  const choices = useYearLeftOut();
  const list = played?.years.get(year) ?? [];
  const time = addUp(
    list.map(({ game }) => game),
    days?.spent ?? [],
    [],
    year,
  );
  const minutes = new Map(time.most.map((bar) => [bar.key, bar.minutes]));
  // First what is on the picture, then its size, and the drawing follows that.
  const picture = yearPicture({
    list,
    year,
    minutes,
    leftOut: choices?.games ?? [],
    hidesTime: choices?.time ?? false,
  });
  const { size } = yearLayout(picture.games.length);
  const { ref, onLayout, share } = useDrawing(size);
  const cut = useShowMore(8);
  const { saving, problem, run } = useSave();
  if (!played || !days || !choices) return <Screen />;

  const { favorites, firstBeaten, longest, busiest, goingOn } = lookBack(list, year, now);
  // With time for only one game there is nothing to compare it with.
  const most = time.most.length > 1 && time.most[0].minutes > time.most[1].minutes ? time.most[0] : null;
  const rows = cut(list);
  const toggle = (id: string) =>
    run(() => {
      const next = choices.games.includes(id)
        ? choices.games.filter((other) => other !== id)
        : [...choices.games, id];
      return settings.set('yearLeavesOut', next.join(','));
    });

  return (
    <Screen>
      <BackLink onPress={() => leavePage('/numbers')} />
      <AppText variant="screenTitle">{`Your ${year}`}</AppText>
      {list.length === 0 ? (
        <Panel main label="Looking back">
          <AppText tone="textMuted">{`Nothing from ${year} is in your journal yet.`}</AppText>
        </Panel>
      ) : (
        <>
          {picture.games.length > 0 && (
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel={describeYearPicture(picture)}
              onLayout={onLayout}
              style={[styles.picture, { aspectRatio: size.width / size.height }]}>
              <YearCard ref={ref} picture={picture} />
            </View>
          )}
          <Problem text={problem} />
          <Button
            label="Share"
            disabled={saving || picture.games.length === 0}
            onPress={() => run(() => share(`${year} in games`))}
          />
          {favorites.length > 0 && (
            <Panel label="Your favorites">
              <PlayedCovers games={favorites.map(({ game }) => ({ game }))} />
            </Panel>
          )}
          {(time.minutes > 0 || firstBeaten || longest || busiest || goingOn.length > 0) && (
            <Panel label="Looking back">
              {time.minutes > 0 && <YearFact label="Time played" value={describePlayTime(time.minutes)} />}
              {most && (
                <YearFact
                  label="Most played"
                  value={`${most.label}, ${describePlayTime(most.minutes)}`}
                  game={list.find(({ game }) => game.id === most.key)?.game}
                />
              )}
              {firstBeaten && (
                <YearFact
                  label="First one you beat"
                  value={`${firstBeaten.game.title}, in ${monthName(firstBeaten.month)}`}
                  game={firstBeaten.game}
                />
              )}
              {longest && (
                <YearFact
                  label="Stayed with you longest"
                  value={`${longest.game.title}, ${longest.months} months`}
                  game={longest.game}
                />
              )}
              {busiest && (
                <YearFact
                  label="Busiest month"
                  value={`${monthName(busiest.month)}, ${countGames(busiest.count)}`}
                />
              )}
              {goingOn.length > 0 && (
                <YearFact
                  label={`Coming along into ${year + 1}`}
                  value={goingOn.map(({ title }) => title).join(', ')}
                />
              )}
            </Panel>
          )}
          <Panel label="On the picture">
            {minutes.size > 0 && (
              <SwitchRow
                label="How long I played"
                on={!choices.time}
                onChange={(on) => run(() => settings.set('yearHidesTime', on ? 'no' : 'yes'))}
              />
            )}
            <View>
              {rows.shown.map(({ game: { id, title } }) => {
                const spent = minutes.get(id);
                return (
                  <CheckRow
                    key={id}
                    label={title}
                    about={spent ? describePlayTime(spent) : undefined}
                    checked={!choices.games.includes(id)}
                    onPress={() => void toggle(id)}
                  />
                );
              })}
            </View>
            {rows.moreLabel && <Button label={rows.moreLabel} kind="quiet" onPress={rows.showMore} />}
            <AppText variant="small">
              A game you leave out stays out of every year. Nothing you wrote is on the picture.
            </AppText>
          </Panel>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  picture: { width: '100%', maxWidth: 420, alignSelf: 'center' },
});
