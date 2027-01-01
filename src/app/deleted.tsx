/** Everything deleted. */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { thisDevice } from '@/config/desktop';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useShowMore } from '@/components/ui/use-show-more';
import { describeDay } from '@/domain/basics/dates';
import { toWords } from '@/domain/writing/markdown';
import { fold } from '@/domain/world/person';
import { trashKinds, type TrashItem } from '@/domain/journal/trash';
import { eraseWithFiles } from '@/state/files/erase';
import { useJournal } from '@/state/journal-context';
import { useTrash } from '@/state/records';
import { useToday } from '@/state/today';
import { space } from '@/theme';

const shownAtFirst = 20;
/** With fewer, looking is as quick as typing. */
const findFrom = 8;
const keyOf = ({ kind, id }: TrashItem) => `${kind}/${id}`;

/** Everything deleted, to bring back or to erase for good. */
export default function DeletedScreen() {
  const journal = useJournal();
  const { trash } = journal;
  const deleted = useTrash();
  const now = useToday();
  const { saving, problem, run } = useSave();
  /** What the player still has to confirm: one of them, or 'all'. */
  const [asking, setAsking] = useState<string | null>(null);
  const cut = useShowMore(shownAtFirst);
  const [typed, setTyped] = useState('');
  // Matches the name, the game and the kind, so typing "note" finds all deleted notes.
  const found = (deleted ?? []).filter(({ kind, title, gameTitle }) =>
    fold([toWords(title), gameTitle, trashKinds[kind]].filter(Boolean).join('\n')).includes(
      fold(typed.trim()),
    ),
  );
  const { shown, moreLabel, showMore } = cut(found);

  // This is for good. The pictures and PDFs that nothing else uses go with it.
  const erase = (work: () => Promise<void>) =>
    run(async () => {
      await eraseWithFiles(journal, work);
      setAsking(null);
    });

  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Deleted</AppText>
      <Panel
        list={shown.length}
        label="Bring something back"
        note={deleted?.length ? String(deleted.length) : undefined}>
        <Problem text={problem} />
        {deleted?.length === 0 && <AppText tone="textMuted">Nothing here.</AppText>}
        {(typed !== '' || (deleted && deleted.length >= findFrom)) && (
          <Field
            label="Find in Deleted"
            finds
            placeholder="A name, a game or a kind"
            value={typed}
            onChangeText={setTyped}
          />
        )}
        {deleted && deleted.length > 0 && found.length === 0 && (
          <AppText tone="textMuted">Nothing matches.</AppText>
        )}
        {shown.map((item) => (
          <View key={keyOf(item)}>
            <View style={styles.row}>
              <View style={styles.name}>
                <AppText numberOfLines={3}>{item.title}</AppText>
                <AppText variant="small">
                  {[
                    trashKinds[item.kind],
                    item.gameTitle,
                    `deleted ${describeDay(item.deletedAt, now).toLowerCase()}`,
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
      {deleted && deleted.length > 1 && typed === '' && (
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
        Things stay here until you delete them forever. Restoring a game brings back everything about it.
        Older backups and the copies on this {thisDevice} still have what you delete. You can delete those
        copies under Backup and restore.
      </AppText>
    </Screen>
  );
}

type ConfirmProps = { question: string; disabled: boolean; onYes: () => void; onNo: () => void };

/** Asks once more before something is gone for good. */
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
