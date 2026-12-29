/** The top of Home: search, filters, sorting and adding. */

import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { openNotepad } from '@/components/notepad/opened';
import { TabGlyph } from '@/components/tabs/tab-box';
import { TourSpot } from '@/components/tour/tour-spot';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { mainTabs } from '@/config/main-tabs';
import type { Game } from '@/domain/games/game';
import { describeLibrary } from '@/domain/games/library';
import { useJournal } from '@/state/journal-context';
import { space, useStyles, useTheme, type Theme } from '@/theme';
import { maxContentWidth, useLayout } from '@/theme/layout';
import type { usePicking } from './selecting';
import { addGame } from './welcome';

type Props = {
  games: Game[];
  /** What the page lists now. */
  shown: Game[];
  picking: ReturnType<typeof usePicking>;
  isList: boolean;
  /** Too narrow for the buttons to stand beside the title. */
  isStacked: boolean;
  /** The room left and right, clear of the clock on an open phone. */
  sides: ViewStyle;
  /** The button that turns the selected games, when its place is here. */
  turnPicked: ReactNode;
  onSelect: () => void;
};

/** The top of Home, outside the list, so it can never scroll out of reach. While games are being selected it says how many. */
export function HomeHeader({ games, shown, picking, isList, isStacked, sides, turnPicked, onSelect }: Props) {
  const { settings } = useJournal();
  const { twoPane } = useLayout();
  const theme = useTheme();
  const styles = useStyles(makeStyles);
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
            <IconButton
              icon={isList ? 'covers' : 'list'}
              label={isList ? 'Show covers' : 'Show a list'}
              onPress={() => void settings.set('libraryView', isList ? 'covers' : 'list')}
            />
            <IconButton icon="search" label="Search your journal" onPress={() => router.push('/search')} />
            <TourSpot step="library">
              <Button label="+ Game" accessibilityLabel="Add a game" kind="quiet" small onPress={addGame} />
            </TourSpot>
            <IconButton
              icon="pad"
              label="Notepad mode"
              hint="Shows your games as folders and pages"
              onPress={() => openNotepad()}
            />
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
          {turnPicked}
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
          {turnPicked}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Select games"
            accessibilityHint="Changes several games at once"
            onPress={onSelect}
            hitSlop={{ left: 8, right: 8 }}
            style={({ pressed }) => [styles.select, pressed && styles.pressed]}>
            <TabGlyph name="select" color={theme.colors.link} />
            <AppText variant="control" tone="link" style={styles.selectText}>
              Select
            </AppText>
          </Pressable>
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
    select: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.xs },
    selectText: { fontSize: 15 },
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
