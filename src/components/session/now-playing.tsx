/** The Now playing window on Home, and switching to another game. */

import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/games/game';
import { didLabel, goingLabel, goingOf, wordsOfGoing } from '@/domain/sessions/going';
import { didIn, latestSession } from '@/domain/sessions/recap';
import { guidesOf, nameOfLink } from '@/domain/journal/link';
import { describePlace } from '@/domain/journal/reading-place';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { useEntries, useGoings, useLinks, useSessions } from '@/state/records';
import { borderWidth, space, useTheme } from '@/theme';
import { useLargeText, useLayout } from '@/theme/layout';
import { AppText } from '@/components/ui/app-text';
import { BoxContext, type BoxControls } from '@/components/page/box-context';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/pictures/cover';
import { openGuide } from '@/components/guides/guide-routes';
import { writeEntry } from '@/components/journal/entry-actions';
import { useShakeThenHold } from '@/components/touch/motion';
import { menuActions, openGame } from '@/components/library/game-card';
import { MemoButton } from '@/components/writing/memo-button';
import { Menu, type MenuItem } from '@/components/ui/menu';
import { Panel } from '@/components/page/panel';
import { TabGlyph } from '@/components/tabs/tab-box';
import { useUndo } from '@/components/ui/undo';

import { buttonRow, SessionButtons } from './session-button';
import { openRecap } from './session-list';
import { useSessionClock } from './timer';

/** What the player did last in a game, and where they were going. */
function useLeftOff(gameId: string) {
  const sessions = useSessions(gameId) ?? [];
  const goings = useGoings(gameId) ?? [];
  const entries = useEntries(gameId) ?? [];
  const session = latestSession(sessions);
  const going = goingOf(sessions, goings, entries);
  const did = session && didIn(session);
  const next = going && !going.todo?.doneAt ? wordsOfGoing(going) : null;
  return { did, next, isEmpty: !did && !next };
}

/** Both in a line each, or nothing. A tap opens the recap. */
export function LeftOff({ game: { id }, isFull = false }: { game: Game; isFull?: boolean }) {
  const { colors } = useTheme();
  const { did, next, isEmpty } = useLeftOff(id);
  if (isEmpty) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[did && `${didLabel}: ${did}`, next && `${goingLabel}: ${next}`]
        .filter(Boolean)
        .join('. ')}
      accessibilityHint="Opens the recap"
      onPress={() => openRecap(id)}
      style={({ pressed }) => [styles.leftOff, pressed && styles.pressed]}>
      {did && (
        <View style={styles.line}>
          <TabGlyph name="done" color={colors.textMuted} />
          <AppText variant="small" style={styles.fills} numberOfLines={isFull ? undefined : next ? 1 : 2}>
            {did}
          </AppText>
        </View>
      )}
      {next && (
        <View style={styles.line}>
          <TabGlyph name="forward" color={colors.accent} />
          <AppText style={styles.fills} numberOfLines={isFull ? undefined : 2}>
            {next}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

/** The guide that was read last and where, right where the player picks the game up again. Nothing before one was opened. */
export function LastGuide({ gameId }: { gameId: string }) {
  const { colors } = useTheme();
  const links = useLinks(gameId);
  const last = links && guidesOf(links).find(({ readAt, hidden }) => readAt > 0 && !hidden.includes('url'));
  if (!last) return null;
  const words = [nameOfLink(last), describePlace(last.place)].filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Guide: ${words}`}
      accessibilityHint="Opens it where you stopped"
      onPress={() => openGuide(gameId, last.id)}
      style={({ pressed }) => [styles.guide, pressed && styles.pressed]}>
      <TabGlyph name="notes" color={colors.link} />
      <AppText tone="link" style={styles.fills} numberOfLines={1}>
        {words}
      </AppText>
      <AppText variant="small" tone="link">
        &gt;
      </AppText>
    </Pressable>
  );
}

type Props = {
  /** Every game that could be here, starting with the one that is. */
  playing: Game[];
  /** What the window is called now. */
  name: string;
  onMenu: (game: Game) => void;
  /** Its window. It stays above the shelves, so holding it only opens its menu. */
  box: Omit<BoxControls, 'moves' | 'isArranging' | 'arrange' | 'lift'>;
};

/**
 * The game being played, with everything for picking it up again. Holding the cover or the title opens
 * the same menu as on a shelf. Filling the page, it has every game to switch to as well.
 */
export function NowPlaying({ playing, name, onMenu, box }: Props) {
  const [game] = playing;
  const held = useShakeThenHold(() => onMenu(game));
  const largeText = useLargeText();
  const [isSwitching, setIsSwitching] = useState(false);
  const { id, title } = game;
  const time = useSessionClock(id);
  const total = time?.hasTime ? `${time.total} played` : undefined;

  const { isFull, isClosed } = box;
  // A narrow title bar would cut both names off.
  const { twoPane } = useLayout();
  const items: MenuItem[] = [
    { label: 'Open game', onPress: () => openGame(id) },
    { label: 'Recap', onPress: () => openRecap(id) },
    ...(playing.length > 1 ? [{ label: 'Switch game', onPress: () => setIsSwitching(true) }] : []),
    { label: 'More', onPress: () => onMenu(game) },
  ];
  const panel = (
    <Panel main label={name} note={isClosed && twoPane ? title : undefined} menu={items}>
      <View style={[styles.game, largeText && styles.stacked]}>
        <Animated.View style={[styles.cover, isFull && styles.large, held.style]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${title}`}
            accessibilityActions={menuActions}
            onAccessibilityAction={() => onMenu(game)}
            onPress={() => openGame(id)}
            onLongPress={held.hold}
            style={({ pressed }) => pressed && styles.pressed}>
            <Cover game={game} />
          </Pressable>
        </Animated.View>
        <View style={!largeText && styles.words}>
          <Pressable
            // The cover says the same to VoiceOver.
            accessible={false}
            onPress={() => openGame(id)}
            onLongPress={held.hold}
            style={({ pressed }) => pressed && styles.pressed}>
            <AppText variant="label" numberOfLines={3}>
              {title}
            </AppText>
          </Pressable>
          {total && <AppText variant="small">{total}</AppText>}
          <LeftOff game={game} isFull={isFull} />
        </View>
      </View>
      <LastGuide gameId={id} />
      <View style={[buttonRow, styles.session]}>
        <SessionButtons small game={game} />
      </View>
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            label="+ Note"
            kind="quiet"
            small
            accessibilityLabel={`Write a note for ${title}`}
            onPress={() => writeEntry({ id, kind: 'note' })}
          />
        </View>
        <View style={styles.action}>
          <Button
            label="+ To-do"
            kind="quiet"
            small
            accessibilityLabel={`Write a to-do for ${title}`}
            onPress={() => writeEntry({ id, kind: 'todo' })}
          />
        </View>
        <MemoButton game={id} title={title} />
        {playing.length > 1 && !isFull && (
          <View style={styles.action}>
            <Button label="Switch game" kind="quiet" small onPress={() => setIsSwitching(true)} />
          </View>
        )}
      </View>
      {isFull && playing.length > 1 && (
        <View style={styles.others}>
          <AppText variant="small">Switch game</AppText>
          <SwitchChoices playing={playing} />
        </View>
      )}
    </Panel>
  );
  return (
    <BoxContext value={{ ...box, moves: [], isArranging: false }}>
      {panel}
      {/* Outside the window, which may be shut. */}
      {isSwitching && <SwitchGame playing={playing} onClose={() => setIsSwitching(false)} />}
    </BoxContext>
  );
}

/** Saves which game is the one now. */
export function usePickNow() {
  const { settings } = useJournal();
  const offer = useUndo();
  return (id: string) => {
    const save = () => settings.set('nowPicked', `${id} ${new Date().toISOString()}`);
    return save().catch(() => offer("That didn't save", save, 'Try again'));
  };
}

/** The games that are played now, to pick the one that is shown. */
function SwitchChoices({ playing, onDone }: { playing: Game[]; onDone?: () => void }) {
  const pick = usePickNow();
  const [now] = playing;
  return (
    <View accessibilityRole="radiogroup" style={styles.choices}>
      {playing.map((game) => (
        <Choice
          key={game.id}
          game={game}
          isNow={game.id === now.id}
          onPick={() => {
            onDone?.();
            if (game.id === now.id) return;
            buzz('pick');
            void pick(game.id);
          }}
        />
      ))}
    </View>
  );
}

/** Every game that is being played, to choose the one that comes first. */
export function SwitchGame({ playing, onClose }: { playing: Game[]; onClose: () => void }) {
  return (
    <Menu title="Switch game" onClose={onClose}>
      <SwitchChoices playing={playing} onDone={onClose} />
    </Menu>
  );
}

/** One of those games, with where the player was in it. */
function Choice({ game, isNow, onPick }: { game: Game; isNow: boolean; onPick: () => void }) {
  const { colors } = useTheme();
  const { next } = useLeftOff(game.id);
  const about = isNow ? 'Showing now' : next;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: isNow }}
      aria-checked={isNow}
      accessibilityLabel={[game.title, about].filter(Boolean).join(', ')}
      onPress={onPick}
      style={({ pressed }) => [
        styles.choice,
        { borderColor: isNow ? colors.accent : colors.panelLine },
        pressed && styles.pressed,
      ]}>
      <View style={styles.small}>
        <Cover game={game} />
      </View>
      <View style={styles.words}>
        <AppText numberOfLines={2}>{game.title}</AppText>
        {about && (
          <AppText variant="small" numberOfLines={1}>
            {about}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  game: { flexDirection: 'row', gap: 12 },
  stacked: { flexDirection: 'column' },
  cover: { width: 66 },
  large: { width: 120 },
  words: { flex: 1, gap: 2 },
  leftOff: { minHeight: 44 },
  line: { flexDirection: 'row', gap: 6 },
  guide: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  fills: { flex: 1 },
  // Keeps the badge on the timer clear of the cover.
  session: { marginTop: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: { flexGrow: 1 },
  others: { gap: space.sm, marginTop: space.sm },
  choices: { gap: space.sm },
  choice: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 6,
    borderWidth,
  },
  small: { width: 36 },
  pressed: { opacity: 0.6 },
});
