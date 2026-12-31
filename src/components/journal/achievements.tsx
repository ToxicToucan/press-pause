/** The Achievements tab of a game. */

import { router } from 'expo-router';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { progressOf, sortAchievements, type Achievement } from '@/domain/journal/achievement';
import { formatDate, today } from '@/domain/basics/dates';
import type { Entry } from '@/domain/journal/entry';
import type { Game } from '@/domain/games/game';
import { toWords } from '@/domain/writing/markdown';
import { toTabChoices } from '@/domain/games/tabs';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { useAchievements, useEntries } from '@/state/records';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { useLargeText } from '@/theme/layout';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Pop, useShakeThenHold } from '@/components/touch/motion';
import { LinkRow } from '@/components/ui/link-row';
import { Menu } from '@/components/ui/menu';
import { Panel } from '@/components/page/panel';
import { PixelEmoji } from '@/components/ui/pixel-emoji';
import { ProgressBar } from '@/components/ui/progress-bar';
import { useUndo } from '@/components/ui/undo';
import { useShowMore } from '@/components/ui/use-show-more';
import { openRead } from './game-routes';

const shownAtFirst = 20;

/** Edits `achievement`, or makes a new one. */
export const writeAchievement = (id: string, achievement?: string) =>
  router.push({ pathname: '/game/[id]/achievement-form', params: { id, achievement } });

/** The player's own achievements in this playthrough. Nothing here comes from a game or a store. */
export function AchievementsTab({ gameId: id }: { gameId: string }) {
  const { achievements: journal } = useJournal();
  const achievements = useAchievements(id);
  const entries = useEntries(id);
  const offerUndo = useUndo();
  const [failed, setFailed] = useState(false);
  const [held, setHeld] = useState<Achievement | null>(null);
  const moreOpen = useShowMore(shownAtFirst);
  const moreEarned = useShowMore(shownAtFirst);
  if (!achievements || !entries) return null;

  // Every change on this tab goes through here, so a save that fails always says so.
  async function attempt(action: () => Promise<void>) {
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    }
  }
  const setEarned = ({ id: which, title, earnedOn }: Achievement, day: string | null) =>
    attempt(async () => {
      await journal.setEarned(which, day);
      if (day) buzz('done');
      offerUndo(day ? `Earned “${title}”` : `“${title}” isn’t earned anymore`, () =>
        journal.setEarned(which, earnedOn),
      );
    });
  const remove = ({ id: which, title }: Achievement) =>
    attempt(async () => {
      await journal.remove(which);
      offerUndo(`Deleted “${title}”`, () => journal.restore(which));
    });

  const { open, earned } = sortAchievements(achievements, entries);
  // Earned and open ones look the same, and each list has its own "more".
  const list = (items: Achievement[], more: typeof moreOpen) => {
    const { shown, moreLabel, showMore } = more(items);
    return (
      <View>
        {shown.map((achievement, index) => (
          <AchievementRow
            key={achievement.id}
            achievement={achievement}
            entry={entries.find((entry) => entry.id === achievement.entryId)}
            first={index === 0}
            onEarn={() => void setEarned(achievement, today())}
            onHold={() => setHeld(achievement)}
          />
        ))}
        {moreLabel && <Button label={moreLabel} kind="quiet" small onPress={showMore} />}
      </View>
    );
  };
  return (
    <>
      <Panel
        main
        fills
        label="Achievements"
        note={achievements.length > 0 ? `${earned.length} of ${achievements.length}` : undefined}>
        <Button label="+ Achievement" kind="quiet" onPress={() => writeAchievement(id)} />
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        {achievements.length === 0 && (
          <AppText tone="textMuted">
            Make up your own, such as beating the first boss without healing. They stay in this journal, apart
            from the game&apos;s real ones.
          </AppText>
        )}
        {open.length > 0 && list(open, moreOpen)}
        {open.length === 0 && earned.length > 0 && <AppText>You earned all of them.</AppText>}
      </Panel>
      {earned.length > 0 && (
        <Panel list={earned.length} label="Earned" note={String(earned.length)}>
          {list(earned, moreEarned)}
        </Panel>
      )}
      {held && (
        <Menu
          title="Achievement"
          onClose={() => setHeld(null)}
          items={[
            held.earnedOn
              ? { label: 'Not earned yet', onPress: () => void setEarned(held, null) }
              : { label: 'Earn', onPress: () => void setEarned(held, today()) },
            {
              label: 'Listen',
              onPress: () => openRead({ id, achievement: held.id, play: 'yes' }),
            },
            { label: 'Edit', onPress: () => writeAchievement(id, held.id) },
            { label: 'Delete', onPress: () => void remove(held) },
          ]}>
          <AppText numberOfLines={3}>{held.title}</AppText>
        </Menu>
      )}
    </>
  );
}

type RowProps = {
  achievement: Achievement;
  /** The to-do it goes with, while that is in the journal. */
  entry: Entry | undefined;
  first: boolean;
  onEarn: () => void;
  onHold: () => void;
};

/** One achievement, with a box to tick when it is earned. */
function AchievementRow({ achievement, entry, first, onEarn, onHold }: RowProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const held = useShakeThenHold(onHold);
  const isLarge = useLargeText();
  const { title, icon, notes, earnedOn, hidden } = achievement;
  const linked = entry && !earnedOn ? progressOf(entry) : null;
  // The small words under the title. Whatever doesn't apply is false and is taken out at the end.
  const about = [
    earnedOn && `Earned ${formatDate(earnedOn)}`,
    linked && (linked.isDone ? `Ready to earn. Done: ${linked.label}` : linked.label),
    hidden.length > 0 && 'Something hidden',
  ].filter((words) => typeof words === 'string');
  return (
    <Animated.View style={[styles.row, first && styles.first, isLarge && styles.stacked, held.style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, notes, ...about].filter(Boolean).join('. ')}
        accessibilityHint="Opens it to read, hear or change"
        accessibilityActions={[{ name: 'menu', label: 'More actions' }]}
        onAccessibilityAction={onHold}
        onPress={() => openRead({ id: achievement.gameId, achievement: achievement.id })}
        onLongPress={held.hold}
        style={({ pressed }) => [styles.open, !isLarge && styles.beside, pressed && styles.pressed]}>
        <Pop value={Boolean(earnedOn)}>
          <View style={[styles.badge, earnedOn !== null && styles.earned]}>
            <PixelEmoji emoji={icon} color={earnedOn ? colors.onAccent : colors.textMuted} size={32} />
          </View>
        </Pop>
        <View style={styles.words}>
          <AppText numberOfLines={3}>{title}</AppText>
          {notes && (
            <AppText variant="small" numberOfLines={2}>
              {toWords(notes)}
            </AppText>
          )}
          {about.map((words) => (
            <AppText key={words} variant="small" tone={linked?.isDone ? 'text' : 'textMuted'}>
              {words}
            </AppText>
          ))}
          {linked && !linked.isDone && linked.fraction !== null && <ProgressBar fraction={linked.fraction} />}
        </View>
      </Pressable>
      {!earnedOn && (
        <Button
          label="Earn"
          kind={linked?.isDone ? 'primary' : 'quiet'}
          small
          accessibilityLabel={`Earn ${title}`}
          onPress={onEarn}
        />
      )}
    </Animated.View>
  );
}

/** One line in the progress box: a way to the first achievement, then how many are earned. */
export function AchievementsLine({ game, onOpen }: { game: Game; onOpen: () => void }) {
  const achievements = useAchievements(game.id);
  // Someone who turned the tab off doesn't want them here either.
  if (!achievements || toTabChoices(game.tabs).achievement === false) return null;
  if (achievements.length === 0) {
    return (
      <View style={lineStyles.half}>
        <Button label="+ Achievement" kind="quiet" small onPress={() => writeAchievement(game.id)} />
      </View>
    );
  }
  const earned = achievements.filter(({ earnedOn }) => earnedOn).length;
  return (
    <View style={lineStyles.whole}>
      <LinkRow
        label="Achievements"
        value={game.hidesProgress ? undefined : `${earned} of ${achievements.length}`}
        onPress={onOpen}
      />
    </View>
  );
}

/** Beside the button for progress, or a row of its own. */
const lineStyles = StyleSheet.create({
  half: { flexGrow: 1 },
  whole: { flexBasis: '100%' },
});

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingVertical: space.sm,
      borderTopWidth: 1,
      borderColor: colors.panelLine,
    },
    first: { borderTopWidth: 0 },
    // Large words need the whole width, so the button goes under them.
    stacked: { flexDirection: 'column', alignItems: 'stretch' },
    beside: { flex: 1 },
    open: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md },
    badge: {
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.box,
    },
    earned: { borderColor: colors.line, backgroundColor: colors.accent },
    words: { flex: 1, gap: 2 },
    pressed: { opacity: 0.6 },
  });
