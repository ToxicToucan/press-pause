/** The top of Home: search, adding and how it is shown. */

import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { TourSpot } from '@/components/tour/tour-spot';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { mainTabs } from '@/config/main-tabs';
import type { Game } from '@/domain/games/game';
import { describeLibrary } from '@/domain/games/library';
import { space, useStyles, type Theme } from '@/theme';
import { maxContentWidth, useLayout } from '@/theme/layout';
import type { usePicking } from './selecting';
import { ViewButton, type ViewChoices } from './view-menu';
import { addGame } from './welcome';

type Props = {
  games: Game[];
  /** What the page lists now. */
  shown: Game[];
  picking: ReturnType<typeof usePicking>;
  /** What the View button starts from. */
  view: ViewChoices;
  /** Too narrow for the buttons to stand beside the title. */
  isStacked: boolean;
  /** The room left and right, clear of the clock on an open phone. */
  sides: ViewStyle;
  /** Undo, Redo and the button that turns the selected games, when their place is here. */
  end: ReactNode;
  onSelect: () => void;
};

/** The top of Home, outside the list, so it can never scroll out of reach. While games are being selected it says how many. */
export function HomeHeader({ games, shown, picking, view, isStacked, sides, end, onSelect }: Props) {
  const { twoPane } = useLayout();
  const styles = useStyles(makeStyles);
  // While games are being selected, the same place says how many there are and ends it.
  const isPicking = picking.isOn;
  return (
    <>
      <View style={[styles.width, styles.header, isStacked && styles.stacked, sides]}>
        <AppText variant="screenTitle" style={styles.headerText} accessibilityLiveRegion="polite">
          {isPicking ? `${picking.count} selected` : mainTabs.index}
        </AppText>
        {isPicking && <Button label="Done" kind="quiet" small onPress={picking.stop} />}
        {!isPicking && (
          <View style={styles.actions}>
            <IconButton icon="search" label="Search your journal" onPress={() => router.push('/search')} />
            <TourSpot step="library">
              <Button label="+ Game" accessibilityLabel="Add a game" kind="quiet" small onPress={addGame} />
            </TourSpot>
            <ViewButton {...view} onSelect={onSelect} />
          </View>
        )}
      </View>
      {isPicking ? (
        <View style={[styles.width, styles.picks, sides]}>
          <Button
            label={`Select all ${shown.length}`}
            kind="quiet"
            small
            disabled={shown.length === 0 || picking.hasAll(shown)}
            onPress={() => picking.pickAll(shown)}
          />
          <Button
            label="Clear"
            accessibilityLabel="Clear what is selected"
            kind="quiet"
            small
            disabled={picking.count === 0}
            onPress={picking.clear}
          />
          {end}
          {picking.elsewhere > 0 && (
            <AppText variant="small" style={styles.elsewhere}>
              {picking.elsewhere} not in this list
            </AppText>
          )}
        </View>
      ) : (
        <View style={[styles.width, styles.line, sides]}>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Opens Your year"
            onPress={() => router.push('/numbers')}
            style={({ pressed }) => [styles.stats, pressed && styles.pressed]}>
            <AppText variant="small" numberOfLines={1} style={styles.statsText}>
              {describeLibrary(games, twoPane ? 4 : 3)}
            </AppText>
            <AppText variant="small" tone="link">
              &gt;
            </AppText>
          </Pressable>
          {end}
        </View>
      )}
    </>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    width: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingBottom: space.xs,
    },
    stacked: { flexDirection: 'column', alignItems: 'stretch' },
    line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    picks: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: space.sm,
      paddingBottom: space.sm,
    },
    elsewhere: { flexShrink: 1 },
    stats: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space.sm,
    },
    statsText: { flexShrink: 1 },
    headerText: { flexGrow: 1, flexShrink: 1 },
    actions: { flexDirection: 'row', gap: space.sm },
    pressed: { opacity: 0.6 },
  });
