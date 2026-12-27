import { router } from 'expo-router';
import { Pressable, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';

import { describeDay } from '@/domain/dates';
import { playStates, type Game } from '@/domain/game';
import { shortPlatform } from '@/domain/platform';
import { describeStars } from '@/domain/score';
import { useCoverGlow } from '@/state/journal-provider';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText, InsideWindow } from './app-text';
import { Cover } from './cover';
import { CheckBox } from './check-row';
import { holdMs } from './feel';
import { CornerCheck, useSelecting } from './selecting';
import { CoverRating, starStripHeight, useSayRating } from './stars';
import { StatusTag } from './status-tag';

export const openGame = (id: string) => router.push({ pathname: '/game/[id]', params: { id } });

/** Tells two games with the same title apart, and says where each one stands. */
export function describeGame(game: Game): string {
  const facts = [
    game.platform,
    game.region,
    game.releaseYear,
    game.playState !== 'notStarted' && playStates[game.playState],
  ].filter(Boolean);
  return facts.length > 0 ? facts.join(' · ') : `Added ${describeDay(game.createdAt).toLowerCase()}`;
}

export const menuActions = [{ name: 'menu', label: 'More actions' }];

/** The cover in the light of its play state. Haven't started stays dark. */
function GlowingCover({
  game,
  tag,
  pressed,
  isPicked,
}: {
  game: Game;
  tag: boolean;
  pressed: boolean;
  /** Left out unless games are being picked. Nothing glows then, so only what is picked stands out. */
  isPicked?: boolean;
}) {
  const { dark, status, colors } = useTheme();
  const glows = useCoverGlow();
  const { playState, rating } = game;
  const isPicking = isPicked !== undefined;
  const fill = glows && !isPicking && playState !== 'notStarted' ? status[playState].fill : null;
  return (
    <View
      style={{
        backgroundColor: colors.background,
        // Brighter under a finger. 8c is 55%.
        boxShadow: isPicked
          ? `0 0 0 4px ${colors.accent}`
          : !fill
            ? undefined
            : pressed
              ? `0 0 ${dark ? '16px 3px' : '14px 4px'} ${fill}`
              : `0 0 12px 1px ${fill}8c`,
      }}>
      <Cover game={game} outline={isPicked ? colors.accent : (fill ?? undefined)} />
      {rating && <CoverRating rating={rating} />}
      {tag && (
        <View style={{ position: 'absolute', left: 0, bottom: rating ? starStripHeight : 0 }}>
          <StatusTag state={playState} />
        </View>
      )}
      {isPicking && <CornerCheck checked={isPicked} />}
    </View>
  );
}

/** Holding a game picks it up, and holding it still opens its menu. VoiceOver has actions for both. */
type Holding = {
  onMenu: () => void;
  onHold: () => void;
  moves: { label: string; onPress: () => void }[];
};

const actionsFor = ({ onMenu, moves }: Holding) => ({
  accessibilityActions: [...menuActions, ...moves.map(({ label }) => ({ name: label, label }))],
  onAccessibilityAction: ({ nativeEvent: { actionName } }: AccessibilityActionEvent) =>
    (moves.find(({ label }) => label === actionName)?.onPress ?? onMenu)(),
});

type Props = {
  game: Game;
  titleLines: number;
  /** Another game has the same title, so the system is named too. */
  shared: boolean;
  /** Its shelf already says how far along it is. */
  onShelf?: boolean;
} & Holding;

/**
 * Such as "PS2 - 1995" on one line, or only the year when both don't fit. The year then wraps to a
 * second line, and only the last line is in sight. So nothing is measured, at any size of text.
 */
function SystemAndYear({ system, year }: { system: string | null; year: number | null }) {
  if (year === null || !system) {
    return (
      (year ?? system) !== null && (
        <AppText variant="small" numberOfLines={1}>
          {year ?? system}
        </AppText>
      )
    );
  }
  return (
    <View style={{ overflow: 'hidden' }}>
      <AppText variant="small" numberOfLines={1} style={{ opacity: 0 }}>
        {'\u00a0'}
      </AppText>
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          flexDirection: 'row',
          flexWrap: 'wrap',
        }}>
        <AppText variant="small" numberOfLines={1}>
          {system}
        </AppText>
        <AppText variant="small" style={{ marginHorizontal: 3 }}>
          -
        </AppText>
        <AppText variant="small" numberOfLines={1}>
          {year}
        </AppText>
      </View>
    </View>
  );
}

export function GameCard({ game, titleLines, shared, onShelf, ...holding }: Props) {
  const { caption } = useTheme();
  const say = useSayRating();
  const selecting = useSelecting(game.id);
  const system = game.platform && shortPlatform(game.platform);
  // A shared title names the system first, because the line under it may have no room for one.
  const title = shared && system ? `${system} · ${game.title}` : game.title;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[game.title, describeGame(game), game.rating && say(game.rating)]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={selecting ? undefined : 'Opens this game'}
      {...(!selecting && actionsFor(holding))}
      onPress={() => openGame(game.id)}
      onLongPress={selecting ? undefined : holding.onHold}
      delayLongPress={holdMs}
      {...selecting?.props}
      style={{ gap: space.sm }}>
      {({ pressed }) => (
        <>
          <GlowingCover game={game} tag={!onShelf} pressed={pressed} isPicked={selecting?.isPicked} />
          <View>
            <AppText style={caption} numberOfLines={titleLines}>
              {title}
            </AppText>
            <SystemAndYear system={shared ? null : system} year={game.releaseYear} />
          </View>
        </>
      )}
    </Pressable>
  );
}

/** One line of the list view, for finding a game by name. */
export function GameRow({ game, ...holding }: { game: Game } & Holding) {
  const styles = useStyles(makeStyles);
  const selecting = useSelecting(game.id);
  const about = [
    game.favorite && 'Favorite',
    describeGame(game),
    game.overall !== null && !game.hidesProgress && `${game.overall}%`,
    game.rating && describeStars(game.rating),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <InsideWindow value={true}>
      <View style={[styles.row, selecting?.isPicked && styles.picked]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${game.title}, ${about}`}
          accessibilityHint={selecting ? undefined : 'Opens this game'}
          {...(!selecting && actionsFor(holding))}
          onPress={() => openGame(game.id)}
          onLongPress={selecting ? undefined : holding.onHold}
          delayLongPress={holdMs}
          {...selecting?.props}
          style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
          {selecting && <CheckBox checked={selecting.isPicked} />}
          <View style={styles.lines}>
            <AppText bold numberOfLines={2}>
              {game.title}
            </AppText>
            <View style={styles.about}>
              {game.favorite && <StatusTag state="favorite" size={20} />}
              <AppText variant="small" numberOfLines={1} style={styles.words}>
                {about}
              </AppText>
            </View>
          </View>
        </Pressable>
        {!selecting && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`More actions for ${game.title}`}
            onPress={holding.onMenu}
            style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
            <AppText variant="control">...</AppText>
          </Pressable>
        )}
      </View>
    </InsideWindow>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      flex: 1,
      flexDirection: 'row',
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surface,
    },
    picked: { borderColor: colors.accent, boxShadow: `0 0 0 2px ${colors.accent}` },
    open: {
      flex: 1,
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingVertical: space.sm,
      paddingLeft: space.md,
    },
    lines: { flex: 1 },
    about: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    words: { flexShrink: 1 },
    more: { width: 52, alignItems: 'center', justifyContent: 'center' },
    pressed: { opacity: 0.6 },
  });
