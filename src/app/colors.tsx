/** Picks a theme. */

import { useState } from 'react';
import { Pressable, StyleSheet, useColorScheme, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { thisDevice } from '@/config/desktop';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { SwitchRow } from '@/components/ui/switch-row';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { usePageColors, useSavedTheme } from '@/state/preferences';
import { borderWidth, choiceName, resolveTheme, space, themeIds, useTheme, type ThemeChoice } from '@/theme';

const choices: readonly ThemeChoice[] = ['auto', ...themeIds];

/** The page to pick a theme, and to say whether a game's page takes the colors of its cover. */
export default function ColorsScreen() {
  const journal = useJournal();
  const current = useSavedTheme();
  const pageColors = usePageColors();
  const { colors } = useTheme();
  const phoneIsDark = useColorScheme() === 'dark';
  const [failed, setFailed] = useState(false);

  async function save(...setting: Parameters<typeof journal.settings.set>) {
    setFailed(false);
    try {
      await journal.settings.set(...setting);
    } catch {
      setFailed(true);
    }
  }

  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Colors</AppText>
      {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      <Panel label="Game pages">
        <SwitchRow
          label="Match cover"
          on={pageColors && pageColors === 'cover'}
          onChange={(on) => void save('pageColors', on ? 'cover' : 'theme')}
        />
        <AppText variant="small">
          Colors each game&apos;s page from its own cover, in place of the theme. For one game only, hold its
          banner or tap its cover under Details.
        </AppText>
      </Panel>
      <Panel label="Theme">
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
                onPress={() => {
                  buzz('pick');
                  void save('theme', choice);
                }}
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
        <AppText variant="small">{`Match ${thisDevice} uses Beige in light mode and Midnight in dark mode.`}</AppText>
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
