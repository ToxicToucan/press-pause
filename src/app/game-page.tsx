import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { LinkRow } from '@/components/link-row';
import { PagePreview } from '@/components/page-preview';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { pageViews, viewOf } from '@/domain/sections';
import {
  gamePictures,
  useGamePicture,
  useGames,
  useJournal,
  useSections,
  type GamePicture,
} from '@/state/journal-provider';
import { space, useStyles, type Theme } from '@/theme';

/** Stands in until there is a game to show. */
const example = { id: 'example', genre: null, cover: 'castle.light', banner: null };

export default function GamePageScreen() {
  const { settings } = useJournal();
  const games = useGames();
  const current = useGamePicture();
  const arrangement = useSections();
  const styles = useStyles(makeStyles);
  const [failed, setFailed] = useState(false);
  if (!games || !current || !arrangement) return <Screen />;
  const view = viewOf(arrangement);

  async function choose(picture: GamePicture) {
    setFailed(false);
    try {
      await settings.set('gamePicture', picture);
    } catch {
      setFailed(true);
    }
  }

  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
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
                onPress={() => void choose(picture)}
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
      <Panel label="Parts of the page">
        <LinkRow
          label="Arrange the page"
          about="Hide what you don't use, or move it"
          value={view ? pageViews[view].label : 'Your own'}
          onPress={() => router.push('/sections')}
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
