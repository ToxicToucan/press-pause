/** How the pages of all games look. */

import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Chip, Chips } from '@/components/ui/chip';
import { LinkRow } from '@/components/ui/link-row';
import { PagePreview } from '@/components/game/page-preview';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { pageViews, viewOf } from '@/domain/games/sections';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import {
  gamePictures,
  gameStarts,
  useGamePicture,
  useGameStart,
  useLayouts,
  useSections,
  type GamePicture,
  type GameStart,
} from '@/state/preferences';
import { useGames } from '@/state/records';
import { space, useStyles, type Theme } from '@/theme';

/** Stands in until there is a game to show. */
const example = { id: 'example', genre: null, cover: 'castle.light', banner: null };

/** Options for the page of a game: its picture, the tab it opens on, and which boxes it has. */
export default function GamePageScreen() {
  const { settings } = useJournal();
  const games = useGames();
  const current = useGamePicture();
  const start = useGameStart();
  const arrangement = useSections();
  const layouts = useLayouts();
  const styles = useStyles(makeStyles);
  const [failed, setFailed] = useState(false);
  if (!games || !current || !start || !arrangement || !layouts) return <Screen />;
  const view = viewOf(arrangement);

  async function save(...setting: Parameters<typeof settings.set>) {
    setFailed(false);
    try {
      await settings.set(...setting);
    } catch {
      setFailed(true);
    }
  }

  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Game page</AppText>
      <Panel main label="Picture">
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        <View accessibilityRole="radiogroup" style={styles.choices}>
          {(Object.keys(gamePictures) as GamePicture[]).map((picture) => {
            const selected = picture === current;
            return (
              <Pressable
                key={picture}
                accessibilityRole="radio"
                accessibilityLabel={gamePictures[picture]}
                accessibilityState={{ checked: selected }}
                aria-checked={selected}
                onPress={() => {
                  buzz('pick');
                  void save('gamePicture', picture);
                }}
                style={({ pressed }) => [styles.choice, pressed && styles.pressed]}>
                <PagePreview game={games[0] ?? example} picture={picture} selected={selected} />
                <View style={[styles.name, selected && styles.selected]}>
                  <AppText
                    variant="small"
                    bold
                    maxFontSizeMultiplier={1.4}
                    tone={selected ? 'onSelected' : 'text'}
                    style={styles.label}>
                    {gamePictures[picture]}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
        <AppText variant="small">
          Banner runs across the top. Backdrop fills the page behind your notes. This is for every game.
        </AppText>
      </Panel>
      <Panel label="Opens on">
        <Chips accessibilityRole="radiogroup">
          {(Object.keys(gameStarts) as GameStart[]).map((name) => (
            <Chip
              key={name}
              role="radio"
              label={gameStarts[name]}
              selected={name === start}
              onPress={() => void save('gameOpens', name)}
            />
          ))}
        </Chips>
        <AppText variant="small">
          Notes is one blank page for each game. Pick it if you only want a backlog with a place to write.
        </AppText>
      </Panel>
      <Panel label="Parts of the page">
        <LinkRow
          label="Arrange the page"
          about="Move its boxes, or tuck them into More"
          value={view ? pageViews[view].label : 'Your own'}
          onPress={() => router.push('/sections')}
        />
        <LinkRow
          label="Layout for new games"
          about="Which boxes and tabs come first"
          value={layouts.starting.name}
          onPress={() => router.push('/layouts')}
        />
      </Panel>
    </Screen>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    choices: { flexDirection: 'row', gap: space.sm },
    choice: { flex: 1, gap: space.sm },
    pressed: { opacity: 0.6 },
    name: { minHeight: 32, justifyContent: 'center' },
    selected: { backgroundColor: colors.selected },
    label: { textAlign: 'center' },
  });
