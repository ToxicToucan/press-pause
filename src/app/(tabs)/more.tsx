import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Screen } from '@/components/screen';
import { appInfo } from '@/config/app-info';
import { useGames } from '@/state/journal-provider';
import { latestSchemaVersion } from '@/storage/migrations';
import { colors, space } from '@/theme';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <AppText style={styles.label}>{label}</AppText>
      <AppText tone="textMuted">{value}</AppText>
    </View>
  );
}

export default function MoreScreen() {
  const games = useGames();
  return (
    <Screen>
      <AppText variant="display">More</AppText>

      <View>
        <AppText variant="heading" style={styles.heading}>
          Your journal
        </AppText>
        <Row label="Games saved" value={games ? String(games.length) : ''} />
        <Row label="Kept" value="On this phone only" />
        <AppText variant="caption" style={styles.note}>
          There&apos;s no backup yet. Deleting the app that holds your journal deletes the journal too.
        </AppText>
      </View>

      <View>
        <AppText variant="heading" style={styles.heading}>
          About
        </AppText>
        <Row label={appInfo.name} value={appInfo.version} />
        <Row label="Journal format" value={String(latestSchemaVersion)} />
        {appInfo.isExpoGo && (
          <AppText variant="caption" style={styles.note}>
            This is a test build running in Expo Go. It needs your PC to open. Once it&apos;s open,
            adding and reading games works without a connection.
          </AppText>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { marginBottom: space.sm },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingVertical: space.md - 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  label: { flexGrow: 1 },
  note: { marginTop: space.sm },
});
