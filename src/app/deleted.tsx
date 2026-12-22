import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { describeDay } from '@/domain/dates';
import { useDeletedGames, useJournal } from '@/state/journal-provider';
import { space } from '@/theme';

export default function DeletedScreen() {
  const { games } = useJournal();
  const deleted = useDeletedGames();
  const [failed, setFailed] = useState(false);
  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Deleted games</AppText>
      <Panel label="Bring one back">
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        {deleted?.length === 0 && <AppText tone="textMuted">Nothing here.</AppText>}
        {deleted?.map((game) => (
          <View key={game.id} style={styles.row}>
            <View style={styles.name}>
              <AppText>{game.title}</AppText>
              <AppText variant="small">{`Deleted ${describeDay(game.deletedAt).toLowerCase()}`}</AppText>
            </View>
            <Button
              label="Restore"
              kind="quiet"
              accessibilityLabel={`Restore ${game.title}`}
              onPress={() => games.restore(game.id).catch(() => setFailed(true))}
            />
          </View>
        ))}
      </Panel>
      <AppText variant="small">Restoring a game brings its notes and status back too.</AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { flex: 1 },
});
