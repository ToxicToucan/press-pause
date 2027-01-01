/** The copies the app keeps by itself, to go back to. */

import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { thisDevice } from '@/config/desktop';
import { describeDay } from '@/domain/basics/dates';
import { autoCopies } from '@/state/files/auto-copies';
import { useToday } from '@/state/today';
import type { BackupSource } from '@/storage/backup';
import { copiesKept, type CopyReason, type JournalCopy } from '@/storage/copies';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { LinkRow } from '@/components/ui/link-row';
import { Panel } from '@/components/page/panel';

const reasons: Record<CopyReason, string> = {
  day: 'Daily copy',
  update: 'Before an app update',
  asked: 'Made by you',
  sync: 'Before syncing',
};

const clock = (instant: string) =>
  new Date(instant).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** What a copy is called in the list. */
const describeCopy = ({ madeAt, reason, games, entries }: JournalCopy, now: Date) => ({
  label: `${describeDay(madeAt, now)}, ${clock(madeAt)}`,
  about: `${reasons[reason]}. ${games === 1 ? '1 game' : `${games} games`}, ${
    entries === 1 ? '1 note' : `${entries} notes`
  }`,
});

/** The copies the app keeps by itself. `onPick` gets one as a backup file. */
export function AutoCopiesBox({
  disabled,
  onPick,
}: {
  disabled: boolean;
  onPick: (read: () => Promise<BackupSource>) => void;
}) {
  const [copies, setCopies] = useState<JournalCopy[] | null>(null);
  const now = useToday();
  const [asking, setAsking] = useState(false);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState('');
  const load = useCallback(
    () =>
      Promise.resolve()
        .then(() => autoCopies()?.list() ?? null)
        .then(setCopies, () => setProblem("The copies couldn't be read. Your journal is fine.")),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  // Everything that changes the copies goes through here, and the list is read again after it.
  async function run(work: () => Promise<unknown> | undefined, failure: string) {
    setProblem('');
    setWorking(true);
    try {
      await work();
      await load();
    } catch {
      setProblem(failure);
    } finally {
      setWorking(false);
      setAsking(false);
    }
  }

  if (!copies && !problem) return null;
  const off = disabled || working;
  return (
    <Panel label={`Copies on this ${thisDevice}`} note={copies?.length ? String(copies.length) : undefined}>
      {problem ? <AppText tone="danger">{problem}</AppText> : null}
      <AppText>
        {`The app keeps the last ${copiesKept} by itself: one for each day with changes, and one before an update that changes how your journal is stored.`}
      </AppText>
      {copies && copies.length > 0 && (
        <View>
          {copies.map((copy) => (
            <LinkRow
              key={copy.id}
              {...describeCopy(copy, now)}
              onPress={() => {
                const keeper = autoCopies();
                if (!off && keeper) onPick(() => keeper.read(copy));
              }}
            />
          ))}
        </View>
      )}
      <Button
        label="Make a copy now"
        kind="quiet"
        disabled={off}
        onPress={() =>
          void run(
            () => autoCopies()?.make('asked'),
            `The copy wasn't made. There may be too little room on the ${thisDevice}.`,
          )
        }
      />
      {copies && copies.length > 0 && !asking && (
        <Button label="Delete these copies" kind="quiet" disabled={off} onPress={() => setAsking(true)} />
      )}
      {asking && (
        <>
          <AppText>Delete every copy? Your journal stays.</AppText>
          <Button
            label="Delete the copies"
            disabled={off}
            onPress={() => void run(() => autoCopies()?.clear(), "They weren't all deleted. Try again.")}
          />
          <Button label="Cancel" kind="quiet" onPress={() => setAsking(false)} />
        </>
      )}
      <AppText variant="small">
        They have hidden and deleted things in them too. Deleting the app deletes these copies, so save a
        backup file somewhere else as well.
      </AppText>
    </Panel>
  );
}
