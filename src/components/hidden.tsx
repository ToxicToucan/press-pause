import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { partNames, type HideableKind, type HideableRecords } from '@/domain/hidden';
import { useJournal, type Revealed } from '@/state/journal-provider';

import { AppText } from './app-text';
import { Button } from './button';
import { FormScreen, Problem, useSave } from './form-screen';
import { Panel } from './panel';
import { buttonRow } from './session-button';

export const chooseHidden = (id: string, kind: HideableKind, record: string) =>
  router.push({ pathname: '/game/[id]/hide', params: { id, kind, record } });

type Props<K extends HideableKind> = {
  kind: K;
  /** As it came, with its hidden parts left out. */
  record: HideableRecords[K];
  revealed: Pick<Revealed<K>, 'isOpen' | 'show' | 'hideAgain'>;
};

/** Says that something is hidden, and lets the player look once or for good. Nothing when nothing is. */
export function HiddenNotice<K extends HideableKind>({ kind, record, revealed }: Props<K>) {
  const { hidden: journal } = useJournal();
  const { saving, problem, run } = useSave();
  if (record.hidden.length === 0) return null;
  const { isOpen, show, hideAgain } = revealed;
  return (
    <Panel label={isOpen ? 'Showing hidden parts' : 'Hidden'}>
      <AppText>{partNames(kind, record.hidden).join(', ')}</AppText>
      {isOpen ? (
        <Button label="Hide again" kind="quiet" onPress={hideAgain} />
      ) : (
        <Button label="Show once" onPress={show} />
      )}
      <Button
        label="Keep showing"
        kind="quiet"
        disabled={saving}
        accessibilityHint="Stops hiding it for this playthrough."
        onPress={() => run(() => journal.setShown(kind, record.id, true))}
      />
      <Problem text={problem} />
      <AppText variant="small">Show once lasts until you leave this page.</AppText>
    </Panel>
  );
}

/** Stands in for a form about something with hidden parts, because a form shows everything. */
export function HiddenGate<K extends HideableKind>({
  title,
  onCancel,
  ...notice
}: Props<K> & { title: string; onCancel: () => void }) {
  return (
    <FormScreen title={title} onCancel={onCancel}>
      <HiddenNotice {...notice} />
      <HideButton kind={notice.kind} record={notice.record} />
    </FormScreen>
  );
}

/** Opens the page where the player picks what to hide. */
export function HideButton<K extends HideableKind>({ kind, record }: Pick<Props<K>, 'kind' | 'record'>) {
  return (
    <Button
      label={record.hidden.length > 0 ? 'Change what’s hidden' : 'Hide spoilers'}
      kind="quiet"
      onPress={() => chooseHidden(record.gameId, kind, record.id)}
    />
  );
}

/** Edit and HideButton side by side, for the bottom of a page. */
export function EditOrHide<K extends HideableKind>({
  onEdit,
  ...hide
}: Pick<Props<K>, 'kind' | 'record'> & { onEdit: () => void }) {
  return (
    <View style={buttonRow}>
      <View style={styles.half}>
        <Button label="Edit" kind="quiet" onPress={onEdit} />
      </View>
      <View style={styles.half}>
        <HideButton {...hide} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ half: { flexGrow: 1 } });
