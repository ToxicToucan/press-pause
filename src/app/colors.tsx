import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useColorScheme, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useJournal, useSavedTheme } from '@/state/journal-provider';
import { borderWidth, choiceName, resolveTheme, space, themeIds, useTheme, type ThemeChoice } from '@/theme';

const choices: readonly ThemeChoice[] = ['auto', ...themeIds];

export default function ColorsScreen() {
  const journal = useJournal();
  const current = useSavedTheme();
  const { colors } = useTheme();
  const phoneIsDark = useColorScheme() === 'dark';
  const [failed, setFailed] = useState(false);

  async function choose(choice: ThemeChoice) {
    setFailed(false);
    try {
      await journal.settings.set('theme', choice);
    } catch {
      setFailed(true);
    }
  }

  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Colors</AppText>
      <Panel label="Pick one">
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        <View accessibilityRole="radiogroup">
          {choices.map((choice) => {
            const name = choiceName(choice);
            const preview = resolveTheme(choice, phoneIsDark).colors;
            const selected = choice === current;
            return (
              <Pressable
                key={choice}
                accessibilityRole="radio"
                accessibilityLabel={name}
                accessibilityState={{ checked: selected }}
                aria-checked={selected}
                onPress={() => void choose(choice)}
                style={({ pressed }) => [styles.choice, pressed && styles.pressed]}>
                <View style={[styles.swatch, { borderColor: colors.boxLine }]}>
                  {[preview.background, preview.surface, preview.text, preview.accent].map((color, index) => (
                    <View key={index} style={[styles.color, { backgroundColor: color }]} />
                  ))}
                </View>
                <AppText bold={selected} style={styles.name}>
                  {name}
                </AppText>
                {selected && <AppText variant="small">In use</AppText>}
              </Pressable>
            );
          })}
        </View>
        <AppText variant="small">Match phone uses Beige in light mode and Midnight in dark mode.</AppText>
      </Panel>
      <Panel label="Credits">
        <AppText variant="small">
          One Dark Pro, Dracula, SynthWave ’84, Catppuccin, Tokyo Night, Gruvbox, Nord, Monokai, Rosé Pine and
          Solarized Light are based on the open-source editor themes with those names. The old computer looks
          are original approximations. None of the makers are connected with this app.
        </AppText>
        <AppText variant="small">
          Fonts: Departure Mono by Helena Zhang, Fusion Pixel by TakWolf and IBM Plex Mono by IBM, under the
          SIL Open Font License.
        </AppText>
      </Panel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  choice: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md },
  pressed: { opacity: 0.6 },
  swatch: { flexDirection: 'row', borderWidth },
  color: { width: 16, height: 24 },
  name: { flex: 1 },
});
