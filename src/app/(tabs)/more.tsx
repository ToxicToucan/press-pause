import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { AppText } from '@/components/app-text';
import { Panel } from '@/components/panel';
import { Row } from '@/components/row';
import { Screen } from '@/components/screen';
import { appInfo } from '@/config/app-info';
import { useDeletedGames, useGames, useSavedTheme } from '@/state/journal-provider';
import { latestSchemaVersion } from '@/storage/migrations';
import { choiceName } from '@/theme';

export default function MoreScreen() {
  const games = useGames();
  const deleted = useDeletedGames();
  const choice = useSavedTheme();
  return (
    <Screen>
      <AppText variant="screenTitle">More</AppText>

      <Panel label="Look">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Colors, ${choice ? choiceName(choice) : ''}`}
          onPress={() => router.push('/colors')}
          style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Row label="Colors" value={`${choice ? choiceName(choice) : ''} >`} />
        </Pressable>
      </Panel>

      <Panel label="Your journal">
        <Row label="Games saved" value={games ? String(games.length) : ''} />
        <Row label="Kept" value="On this phone only" />
        {deleted && deleted.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Deleted games, ${deleted.length}`}
            onPress={() => router.push('/deleted')}
            style={({ pressed }) => [
              { minHeight: 44, justifyContent: 'center' },
              pressed && { opacity: 0.6 },
            ]}>
            <Row label="Deleted games" value={`${deleted.length} >`} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Backup and restore"
          onPress={() => router.push('/backup')}
          style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Row label="Backup and restore" value=">" />
        </Pressable>
        <AppText variant="small">
          Deleting the app deletes your journal too, so save a backup file now and then.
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
