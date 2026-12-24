import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { AppText } from '@/components/app-text';
import { AutoCopiesBox } from '@/components/auto-copies-box';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Panel } from '@/components/panel';
import { Row } from '@/components/row';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { describeDay } from '@/domain/dates';
import { NewerJournalError, ValidationError } from '@/domain/errors';
import {
  dropSafetyCopy,
  hasSafetyCopy,
  keepSafetyCopy,
  pickBackupFile,
  readSafetyCopy,
  shareFile,
} from '@/state/backup-files';
import { nothingPicked, otherWay, readOpened, useOpenedFile } from '@/state/opened-files';
import { useHiddenCount, useJournal } from '@/state/journal-provider';
import type { BackupPreview } from '@/storage/backup';
import { readableCopy } from '@/storage/readable';

/** Shown in the window whose button was tapped, or it could be out of sight. */
type Place = 'save' | 'share' | 'restore';
type Message = { text: string; problem?: boolean };

const today = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
};

/** What restoring would do to the journal as it is now. */
function Changes({ preview }: { preview: BackupPreview }) {
  const { goes, gamesThatGo, comesBack, getsOlder, isSame } = preview;
  const named = gamesThatGo.slice(0, 5).join(', ');
  const more = gamesThatGo.length - 5;
  if (isSame) return <AppText>It matches your journal.</AppText>;
  return (
    <>
      {!goes && !comesBack && !getsOlder && (
        <AppText>
          Only small things are different, such as settings, the order of a list or what is deleted.
        </AppText>
      )}
      {comesBack && <AppText>{`Comes back: ${comesBack}.`}</AppText>}
      {getsOlder && <AppText>{`Changed since then, and goes back to how it was: ${getsOlder}.`}</AppText>}
      {goes && (
        <AppText tone="danger">
          {`Isn't in the backup, so it goes: ${goes}.${named ? ` Games: ${named}${more > 0 ? ` and ${more} more` : ''}.` : ''}`}
        </AppText>
      )}
      <AppText variant="small">Your journal as it is now stays on this phone as a copy.</AppText>
    </>
  );
}

export default function BackupScreen() {
  const journal = useJournal();
  const { backup } = journal;
  const hidden = useHiddenCount();
  const offerUndo = useUndo();
  const [message, setMessage] = useState<Message | null>(null);
  const [place, setPlace] = useState<Place>('save');
  const [chosen, setChosen] = useState<{ text: string; preview: BackupPreview } | null>(null);
  const [hasEarlier, setHasEarlier] = useState(hasSafetyCopy);
  const [working, setWorking] = useState(false);
  /** The page was opened with a file, from Files or a share sheet. */
  const [cameIn, setCameIn] = useState(false);
  const busy = useRef(false);

  async function run(where: Place, action: () => Promise<Message | null>, failure: string) {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setMessage(null);
    setPlace(where);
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
    run(
      'save',
      async () => {
        await shareFile(`journal-backup-${today()}`, 'json', await backup.create());
        return null;
      },
      "The backup file wasn't made. Your journal is fine. Try again.",
    );

  const shareReadable = () =>
    run(
      'share',
      async () => {
        await shareFile(`journal-${today()}`, 'md', await readableCopy(journal));
        return null;
      },
      "The file wasn't made. Your journal is fine. Try again.",
    );

  const choose = () =>
    run(
      'restore',
      async () => {
        setChosen(null);
        const text = await pickBackupFile();
        if (text === null) return { text: nothingPicked };
        setChosen({ text, preview: await backup.preview(text) });
        return null;
      },
      "That file couldn't be opened. Your journal hasn't changed.",
    );

  const restore = (text: string) =>
    run(
      'restore',
      async () => {
        const before = await backup.restore(text, keepSafetyCopy);
        setChosen(null);
        setHasEarlier(true);
        offerUndo('Restored the backup', () => backup.restore(before));
        return { text: 'Done. Your journal is now the one from the backup.' };
      },
      "The backup wasn't restored. Your journal hasn't changed.",
    );

  const chooseCopy = (read: () => Promise<string>) =>
    run(
      'restore',
      async () => {
        setChosen(null);
        const text = await read();
        setChosen({ text, preview: await backup.preview(text) });
        return null;
      },
      "That copy couldn't be opened. Your journal hasn't changed.",
    );

  useOpenedFile(busy, (name) => {
    setCameIn(true);
    void run(
      'restore',
      async () => {
        setChosen(null);
        const text = await readOpened(name, (file) => file.text());
        setChosen({ text, preview: await backup.preview(text) });
        return null;
      },
      "That file couldn't be opened. Your journal hasn't changed.",
    );
  });

  const chooseEarlier = () =>
    run(
      'restore',
      async () => {
        const text = await readSafetyCopy();
        if (text !== null) setChosen({ text, preview: await backup.preview(text) });
        return null;
      },
      "That copy couldn't be opened. Your journal hasn't changed.",
    );

  const dropEarlier = () =>
    run(
      'restore',
      async () => {
        dropSafetyCopy();
        setHasEarlier(false);
        return null;
      },
      "That copy wasn't deleted. Try again.",
    );

  const messageIn = (where: Place) =>
    message &&
    place === where && (
      <AppText tone={message.problem ? 'danger' : undefined} accessibilityLiveRegion="polite">
        {message.text}
      </AppText>
    );

  const restoring = (
    <Panel label="Restore">
      {messageIn('restore')}
      {chosen ? (
        <>
          <AppText>The file is whole. Nothing has changed yet.</AppText>
          <Row label="Made" value={describeDay(chosen.preview.createdAt)} />
          <Row label="Games" value={String(chosen.preview.games)} />
          <Row label="Notes, to-dos and discoveries" value={String(chosen.preview.entries)} />
          <Row label="Stopping points" value={String(chosen.preview.sessions)} />
          <Row label="Photos" value={String(chosen.preview.photos)} />
          <Changes preview={chosen.preview} />
          <Button label="Replace my journal" disabled={working} onPress={() => restore(chosen.text)} />
          <Button label="Cancel" kind="quiet" disabled={working} onPress={() => setChosen(null)} />
        </>
      ) : (
        <>
          <AppText>Pick a backup file. You see what&apos;s in it before anything changes.</AppText>
          <Button label="Choose a backup file" kind="quiet" disabled={working} onPress={choose} />
          <AppText variant="small">{otherWay('backup')}</AppText>
        </>
      )}
    </Panel>
  );

  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Backup and restore</AppText>

      {/* A file that was opened with the app is what the player came for. */}
      {cameIn && restoring}
      <Panel main label="Save a copy">
        {messageIn('save')}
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
        {messageIn('share')}
        <AppText>
          A file anyone can read, with your notes, characters, places and links. It leaves out photos and
          whatever you hid or deleted. It can&apos;t be restored from.
        </AppText>
        <Button label="Make a readable copy" kind="quiet" disabled={working} onPress={shareReadable} />
        <AppText variant="small">For a single game, use Share as text at the bottom of its page.</AppText>
      </Panel>

      {!cameIn && restoring}

      {!chosen && <AutoCopiesBox disabled={working} onPick={chooseCopy} />}

      {hasEarlier && !chosen && (
        <Panel label="Before the last restore">
          <AppText>The journal you replaced is still on this phone, in case you want it back.</AppText>
          <Button label="Look at it" kind="quiet" disabled={working} onPress={chooseEarlier} />
          <Button label="Delete that copy" kind="quiet" disabled={working} onPress={dropEarlier} />
        </Panel>
      )}
    </Screen>
  );
}
