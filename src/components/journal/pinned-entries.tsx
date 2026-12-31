/** Pinned notes and to-dos of all games, on Home. */

import { Pressable, StyleSheet, View } from 'react-native';

import type { Entry } from '@/domain/journal/entry';
import type { Game } from '@/domain/games/game';
import { borderWidth, useStyles, type Theme } from '@/theme';
import { AppText, InsideWindow } from '@/components/ui/app-text';
import { useShowMore } from '@/components/ui/use-show-more';
import { useEntryActions } from './entry-actions';
import { EntryRow } from './entries';

const pinnedAtFirst = 4;

/** Pinned entries of every game, for the main page, where they open under a heading of their own. */
export function PinnedEntries({ entries, games }: { entries: Entry[]; games: Game[] }) {
  const styles = useStyles(makeStyles);
  const { failed, toggle, toggleStep, orderSteps, count, remove, swipes, hold, menu } =
    useEntryActions(entries);
  const { shown, moreLabel, showMore } = useShowMore(pinnedAtFirst)(entries);
  return (
    <InsideWindow value={true}>
      <View style={styles.pinned}>
        {menu}
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        <View>
          {shown.map((entry, index) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              all={entries}
              first={index === 0}
              gameTitle={games.find(({ id }) => id === entry.gameId)?.title}
              names={[]}
              onToggle={() => toggle(entry)}
              onCount={(amount) => count(entry, amount)}
              onStep={toggleStep}
              onOrder={(order, moved) => void orderSteps(entry, order, moved)}
              onRemoveStep={(step) => void remove(step)}
              swipes={swipes(entry)}
              onHold={() => hold(entry)}
            />
          ))}
          {moreLabel && (
            <Pressable accessibilityRole="button" onPress={showMore} style={styles.fold}>
              <AppText tone="link">{moreLabel}</AppText>
            </Pressable>
          )}
        </View>
      </View>
    </InsideWindow>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    pinned: {
      paddingHorizontal: 12,
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surface,
    },
    fold: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  });
