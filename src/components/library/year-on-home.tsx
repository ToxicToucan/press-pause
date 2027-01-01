/** The box about the year, on Home from late December to the end of January. */

import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { describeYear, yearToLookBackOn } from '@/domain/games/year';
import { useJournal } from '@/state/journal-context';
import { useYearChoices } from '@/state/preferences';
import { usePlayedYears } from '@/state/records';
import { useToday } from '@/state/today';
import { space } from '@/theme';

import { AppText, InsideWindow } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/pictures/cover';
import { Panel } from '@/components/page/panel';
import { useUndo } from '@/components/ui/undo';

const fewCovers = 5;

/** On Home as the year ends, until it is put away. Nothing is there for the rest of the year. */
export function YearOnHome() {
  const year = yearToLookBackOn(useToday());
  return year === null ? null : <YearBox year={year} />;
}

/** The box itself, when there is a year to show. */
function YearBox({ year }: { year: number }) {
  const { settings } = useJournal();
  const played = usePlayedYears();
  const choices = useYearChoices();
  const offer = useUndo();
  const games = played?.years.get(year);
  if (!games || !choices || played?.isSample || choices.putAway === String(year)) return null;
  // Put away for this year only. The next one shows up by itself.
  const putAway = () =>
    settings.set('yearPutAway', String(year)).then(
      () =>
        offer('Put away. Your year is still in Options', () =>
          settings.set('yearPutAway', choices.putAway ?? ''),
        ),
      () => offer("That didn't save", () => settings.set('yearPutAway', String(year)), 'Try again'),
    );
  return (
    <View style={styles.place}>
      <InsideWindow value={false}>
        <Panel label={`Your ${year} in games`} fills={false}>
          <View style={styles.row}>
            {games.slice(0, fewCovers).map(({ game }) => (
              <View key={game.id} style={styles.cover}>
                <Cover game={game} />
              </View>
            ))}
          </View>
          <AppText>{describeYear(games)}</AppText>
          <View style={styles.row}>
            <View style={styles.each}>
              <Button
                label="Look back"
                small
                onPress={() => router.push({ pathname: '/year', params: { year: String(year) } })}
              />
            </View>
            <View style={styles.each}>
              <Button
                label="Not now"
                accessibilityLabel={`Put your ${year} away`}
                kind="quiet"
                small
                onPress={() => void putAway()}
              />
            </View>
          </View>
        </Panel>
      </InsideWindow>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { paddingTop: space.sm, paddingBottom: space.md },
  row: { flexDirection: 'row', gap: space.sm },
  each: { flex: 1 },
  // As in a full row of them, also when there are fewer. On a wide page they would push the shelves away.
  cover: { flexGrow: 0, flexShrink: 1, flexBasis: '18%', maxWidth: 80 },
});
