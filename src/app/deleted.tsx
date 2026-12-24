import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { useMore } from '@/components/use-more';
import { describeDay } from '@/domain/dates';
import { trashKinds, type TrashItem } from '@/domain/trash';
import { useJournal, useTrash } from '@/state/journal-provider';
import { space } from '@/theme';

const shownAtFirst = 20;
const keyOf = ({ kind, id }: TrashItem) => `${kind}/${id}`;

/** Everything deleted, to bring back or to erase for good. */
export default function DeletedScreen() {
  const { trash } = useJournal();
  const deleted = useTrash();
  const { saving, problem, run } = useSave();
  /** What the player still has to confirm: one of them, or 'all'. */
  const [asking, setAsking] = useState<string | null>(null);
  const cut = useMore(shownAtFirst);
  const { shown, moreLabel, showMore } = cut(deleted ?? []);

  const erase = (work: () => Promise<void>) =>
    run(async () => {
      await work();
      setAsking(null);
    });

  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Deleted</AppText>
      <Panel label="Bring something back" note={deleted?.length ? String(deleted.length) : undefined}>
        <Problem text={problem} />
        {deleted?.length === 0 && <AppText tone="textMuted">Nothing here.</AppText>}
        {shown.map((item) => (
          <View key={keyOf(item)}>
            <View style={styles.row}>
              <View style={styles.name}>
                <AppText numberOfLines={3}>{item.title}</AppText>
                <AppText variant="small">
                  {[
                    trashKinds[item.kind],
                    item.gameTitle,
                    `deleted ${describeDay(item.deletedAt).toLowerCase()}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </AppText>
              </View>
              <Button
                label="Restore"
                kind="quiet"
                small
                disabled={saving}
                accessibilityLabel={`Restore ${item.title}`}
                onPress={() => run(() => trash.restore(item.kind, item.id))}
              />
              <Button
                label="×"
                kind="quiet"
                small
                disabled={saving}
                accessibilityLabel={`Delete ${item.title} forever`}
                onPress={() => setAsking(keyOf(item))}
              />
            </View>
            {asking === keyOf(item) && (
              <Confirm
                question={
                  item.kind === 'game'
                    ? 'Delete this game and everything written about it forever?'
                    : item.kind === 'run'
                      ? 'Delete this playthrough and everything written in it forever?'
                      : 'Delete this forever? Its photos and links go too.'
                }
                disabled={saving}
                onYes={() => erase(() => trash.erase(item.kind, item.id))}
                onNo={() => setAsking(null)}
              />
            )}
          </View>
        ))}
        {moreLabel && <Button label={moreLabel} kind="quiet" onPress={showMore} />}
      </Panel>
      {deleted && deleted.length > 1 && (
        <Panel label="Clear out">
          {asking === 'all' ? (
            <Confirm
              question={`Delete all ${deleted.length} forever?`}
              disabled={saving}
              onYes={() => erase(trash.eraseAll)}
              onNo={() => setAsking(null)}
            />
          ) : (
            <Button label="Delete all of it forever" kind="quiet" onPress={() => setAsking('all')} />
          )}
        </Panel>
      )}
      <AppText variant="small">
        Things stay here until you delete them forever. Restoring a game brings everything about it back.
        Backup files you saved earlier still have what was in them, and so do the copies the app keeps, also
        the one from before a restore, all of which you can delete in Backup.
      </AppText>
    </Screen>
  );
}

type ConfirmProps = { question: string; disabled: boolean; onYes: () => void; onNo: () => void };

function Confirm({ question, disabled, onYes, onNo }: ConfirmProps) {
  return (
    <View style={styles.confirm} accessibilityLiveRegion="polite">
      <AppText tone="danger">{`${question} This can’t be undone.`}</AppText>
      <View style={styles.row}>
        <View style={styles.name}>
          <Button label="Delete forever" disabled={disabled} onPress={onYes} />
        </View>
        <View style={styles.name}>
          <Button label="Keep" kind="quiet" disabled={disabled} onPress={onNo} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { flex: 1 },
  confirm: { gap: space.sm, paddingVertical: space.sm },
});
