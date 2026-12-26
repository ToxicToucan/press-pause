import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { CheckRow } from '@/components/check-row';
import { Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { SwitchRow } from '@/components/switch-row';
import { useDrawing } from '@/components/use-drawing';
import { useMore } from '@/components/use-more';
import { describePicture, pictureSize, YearCard } from '@/components/year-picture';
import { describePlayTime } from '@/domain/session';
import { yearPicture } from '@/domain/year-picture';
import { useGames, useJournal, usePlayedDays, useSampleGame, useYearLeftOut } from '@/state/journal-provider';

/** A picture of one year to share. The player sees all of it first and picks what is on it. */
export default function YearScreen() {
  const params = useLocalSearchParams<{ year?: string }>();
  const year = Number(params.year) || new Date().getFullYear();
  const { settings } = useJournal();
  const all = useGames();
  const days = usePlayedDays();
  const sample = useSampleGame();
  const choices = useYearLeftOut();
  const { ref, onLayout, share } = useDrawing(pictureSize);
  const cut = useMore(8);
  const { saving, problem, run } = useSave();
  if (!all || !days || sample === undefined || !choices) return <Screen />;

  // The made-up game isn't part of anyone's year.
  const games = all.filter(({ id }) => id !== sample?.id);
  const about = { games, ...days, year };
  const picture = yearPicture({
    ...about,
    leftOut: choices.games,
    hidesTime: choices.time,
  });
  const { rows } = yearPicture({ ...about, leftOut: [], hidesTime: false });
  const list = cut(rows);
  const toggle = (id: string) =>
    run(() => {
      const next = choices.games.includes(id)
        ? choices.games.filter((other) => other !== id)
        : [...choices.games, id];
      return settings.set('yearLeavesOut', next.join(','));
    });

  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/numbers'))} />
      <AppText variant="screenTitle">{`Your ${year}`}</AppText>
      {rows.length === 0 ? (
        <Panel main label="On the picture">
          <AppText tone="textMuted">{`Nothing from ${year} is in your journal yet.`}</AppText>
        </Panel>
      ) : (
        <>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={describePicture(picture)}
            onLayout={onLayout}
            style={styles.picture}>
            <YearCard ref={ref} picture={picture} />
          </View>
          <Problem text={problem} />
          <Button
            label="Share"
            disabled={saving || picture.rows.length === 0}
            onPress={() => run(() => share(`${year} in games`))}
          />
          <AppText variant="small">
            Only what you see goes along, and only where you send it. Nothing you wrote is on it.
          </AppText>
          <Panel label="On the picture">
            <SwitchRow
              label="How long I played"
              on={!choices.time}
              onChange={(on) => run(() => settings.set('yearHidesTime', on ? 'no' : 'yes'))}
            />
            <View>
              {list.shown.map(({ id, title, minutes }) => (
                <CheckRow
                  key={id}
                  label={title}
                  about={minutes === null ? undefined : describePlayTime(minutes)}
                  checked={!choices.games.includes(id)}
                  onPress={() => void toggle(id)}
                />
              ))}
            </View>
            {list.moreLabel && <Button label={list.moreLabel} kind="quiet" onPress={list.showMore} />}
            <AppText variant="small">A game you leave out stays out of every year.</AppText>
          </Panel>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  picture: {
    width: '100%',
    maxWidth: 420,
    aspectRatio: pictureSize.width / pictureSize.height,
    alignSelf: 'center',
  },
});
