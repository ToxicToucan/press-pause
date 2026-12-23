import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Panel } from '@/components/panel';
import { Row } from '@/components/row';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { describeDay } from '@/domain/dates';
import { NewerJournalError, ValidationError } from '@/domain/errors';
import { pickBackupFile, shareFile } from '@/state/backup-files';
import { useGames, useHiddenCount, useJournal } from '@/state/journal-provider';
import { parseBackup, summarize, type BackupSummary } from '@/storage/backup';
import { readableCopy } from '@/storage/readable';

type Message = { text: string; problem?: boolean };

const today = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
};

export default function BackupScreen() {
  const journal = useJournal();
  const { backup } = journal;
  const hidden = useHiddenCount();
  const games = useGames();
  const offerUndo = useUndo();
  const [message, setMessage] = useState<Message | null>(null);
  const [chosen, setChosen] = useState<{ text: string; summary: BackupSummary } | null>(null);
  const [working, setWorking] = useState(false);
  const busy = useRef(false);

  async function run(action: () => Promise<Message | null>, failure: string) {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setMessage(null);
    try {
      setMessage(await action());
    } catch (error) {
      const known = error instanceof ValidationError || error instanceof NewerJournalError;
      setMessage({ text: known ? error.message : failure, problem: true });
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }

  const save = () =>
    run(async () => {
      await shareFile(`journal-backup-${today()}`, 'json', await backup.create());
      return null;
    }, "The backup file wasn't made. Your journal is fine. Try again.");

  const shareReadable = () =>
    run(async () => {
      await shareFile(`journal-${today()}`, 'md', await readableCopy(journal));
      return null;
    }, "The file wasn't made. Your journal is fine. Try again.");

  const choose = () =>
    run(async () => {
      setChosen(null);
      const text = await pickBackupFile();
      if (text !== null) setChosen({ text, summary: summarize(parseBackup(text)) });
      return null;
    }, "That file couldn't be opened. Your journal hasn't changed.");

  const restore = (text: string) =>
    run(async () => {
      const before = await backup.restore(text);
      setChosen(null);
      offerUndo('Restored the backup', () => backup.restore(before));
      return { text: 'Done. Your journal is now the one from the backup.' };
    }, "The backup wasn't restored. Your journal hasn't changed.");

  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Backup</AppText>
      {message && (
        <AppText tone={message.problem ? 'danger' : undefined} accessibilityLiveRegion="polite">
          {message.text}
        </AppText>
      )}

      <Panel main label="Save a copy">
        <AppText>
          Puts your games, notes and stopping points in one file. Keep it somewhere off this phone, such as
          iCloud Drive or your PC.
        </AppText>
        <Button label="Save backup file" disabled={working} onPress={save} />
        <AppText variant="small">
          {`This one is for you. It has everything in it, ${hidden ? 'hidden spoilers' : 'anything hidden'} and deleted things too, and anyone who has the file can read it. It isn't sent anywhere unless you choose where.`}
        </AppText>
      </Panel>

      <Panel label="Share as text">
        <AppText>
          A file anyone can read, with your notes, characters, places and links. It leaves out photos and
          whatever you hid or deleted. It can&apos;t be restored from.
        </AppText>
        <Button label="Make a readable copy" kind="quiet" disabled={working} onPress={shareReadable} />
        <AppText variant="small">For a single game, use Share as text at the bottom of its page.</AppText>
      </Panel>

      <Panel label="Restore">
        {chosen ? (
          <>
            <Row label="Made" value={describeDay(chosen.summary.createdAt)} />
            <Row label="Games" value={String(chosen.summary.games)} />
            <Row label="Notes, to-dos and discoveries" value={String(chosen.summary.entries)} />
            <Row label="Stopping points" value={String(chosen.summary.sessions)} />
            <AppText>
              {games?.length
                ? `This replaces everything in the app now, including ${games.length === 1 ? '1 game' : `${games.length} games`}.`
                : 'Your journal is empty, so nothing gets replaced.'}
            </AppText>
            <Button label="Replace my journal" disabled={working} onPress={() => restore(chosen.text)} />
            <Button label="Cancel" kind="quiet" disabled={working} onPress={() => setChosen(null)} />
          </>
        ) : (
          <>
            <AppText>Pick a backup file. You see what&apos;s in it before anything changes.</AppText>
            <Button label="Choose a backup file" kind="quiet" disabled={working} onPress={choose} />
          </>
        )}
      </Panel>
    </Screen>
  );
}
