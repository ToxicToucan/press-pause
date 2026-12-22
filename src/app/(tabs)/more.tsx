import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Panel } from '@/components/panel';
import { Row } from '@/components/row';
import { Screen } from '@/components/screen';
import { appInfo } from '@/config/app-info';
import { useGames, useJournal, useSavedLook } from '@/state/journal-provider';
import { latestSchemaVersion } from '@/storage/migrations';
import { lookIds, looks, space, useTheme, type LookId } from '@/theme';

export default function MoreScreen() {
  const games = useGames();
  const journal = useJournal();
  const current = useSavedLook();
  const { colors, borderWidth } = useTheme();
  const [failed, setFailed] = useState(false);

  async function choose(look: LookId) {
    setFailed(false);
    try {
      await journal.settings.set('look', look);
    } catch {
      setFailed(true);
    }
  }

  return (
    <Screen>
      <AppText variant="screenTitle">More</AppText>

      <Panel label="Look">
        <View accessibilityRole="radiogroup">
          {lookIds.map((look) => {
            const { name, theme } = looks[look];
            const selected = look === current;
            return (
              <Pressable
                key={look}
                accessibilityRole="radio"
                accessibilityLabel={name}
                accessibilityState={{ checked: selected }}
                aria-checked={selected}
                onPress={() => void choose(look)}
                style={({ pressed }) => [styles.look, pressed && styles.pressed]}>
                <View style={[styles.swatch, { borderWidth, borderColor: colors.line }]}>
                  {[theme.colors.background, theme.colors.surfaceRaised, theme.colors.accent].map((color) => (
                    <View key={color} style={[styles.color, { backgroundColor: color }]} />
                  ))}
                </View>
                <AppText bold={selected} style={styles.lookName}>
                  {name}
                </AppText>
                {selected && <AppText variant="small">In use</AppText>}
              </Pressable>
            );
          })}
        </View>
        {failed && (
          <AppText variant="small" tone="danger">
            That didn&apos;t save. Try again.
          </AppText>
        )}
      </Panel>

      <Panel label="Your journal">
        <Row label="Games saved" value={games ? String(games.length) : ''} />
        <Row label="Kept" value="On this phone only" />
        <AppText variant="small">
          There&apos;s no backup yet. Deleting the app that holds your journal deletes the journal too.
        </AppText>
      </Panel>

      <Panel label="About">
        <Row label={appInfo.name} value={appInfo.version} />
        <Row label="Journal format" value={String(latestSchemaVersion)} />
        {appInfo.isExpoGo && (
          <AppText variant="small">
            This is a test build running in Expo Go. It needs your PC to open. Once it&apos;s open, adding and
            reading games works without a connection.
          </AppText>
        )}
      </Panel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  look: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md },
  pressed: { opacity: 0.6 },
  swatch: { flexDirection: 'row' },
  color: { width: 16, height: 24 },
  lookName: { flex: 1 },
});
