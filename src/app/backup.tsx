/** Making a backup, and restoring one. */

import { router } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { isDesktop, thisDevice } from '@/config/desktop';
import { isAndroid } from '@/config/phone';
import { AppText } from '@/components/ui/app-text';
import { AutoCopiesBox } from '@/components/options/auto-copies-box';
import { FolderBackupBox } from '@/components/options/folder-backup-box';
import { SideBySide } from '@/components/options/side-by-side';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';
import { PopUp } from '@/components/ui/pop-up';
import { Row } from '@/components/ui/row';
import { Screen } from '@/components/page/screen';
import { LinkRow } from '@/components/ui/link-row';
import { ShareAs } from '@/components/sharing/share-as';
import { SwitchRow } from '@/components/ui/switch-row';
import { useSwitchSetting } from '@/components/ui/use-switch-setting';
import { useUndo } from '@/components/ui/undo';
import { isOwnersCopy } from '@/config/app-info';
import { describeDay, today } from '@/domain/basics/dates';
import { describeSize } from '@/domain/pictures/photo';
import { textDocument } from '@/domain/writing/document';
import { NewerJournalError, ValidationError } from '@/domain/basics/errors';
import {
  dropOpened,
  dropSafetyCopy,
  hasSafetyCopy,
  pickBackupFile,
  readBackup,
  readSafetyCopy,
  safetyCopies,
  shareFile,
  shareLarge,
} from '@/state/files/backup-files';
import { noteChecked } from '@/state/files/checked-backup';
import { canBackUpByItself } from '@/state/files/folder-backup';
import { nothingPicked, otherWay, readOpened, useOpenedFile } from '@/state/files/opened-files';
import { useDraftKeeper } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useBackupPdfs } from '@/state/preferences';
import { useHiddenCount, useLastBackup, usePdfRoom } from '@/state/records';
import { useToday } from '@/state/today';
import type { BackupPreview, BackupSource } from '@/storage/backup';
import { readableCopy } from '@/storage/readable-copy';

/** Shown in the window whose button was tapped, or it could be out of sight. */
type Place = 'save' | 'restore';
type Message = { text: string; problem?: boolean };

/** Nothing in the journal would go or change, such as in an app that was just installed. */
const onlyAdds = ({ goes, getsOlder, getsNewer, showsAgain, hidesAgain, hasDrafts }: BackupPreview) =>
  !goes && !getsOlder && !getsNewer && !showsAgain && !hidesAgain && !hasDrafts;

/** The backup of a page that was left before its button was tapped, for "Go back to it". */
let leftBehind: BackupSource | null = null;

const pdfs = (count: number) => (count === 1 ? '1 PDF' : `${count} PDFs`);

/** Nothing is left to bring back: the journal is the same, and no manual is missing. */
const hasAll = ({ isSame, pdfs: found }: BackupPreview) => isSame && !found?.comes;

/** What is to say about the PDFs of manuals and guides. */
function PdfNews({ preview: { pdfs: found } }: { preview: BackupPreview }) {
  if (!found) return null;
  return (
    <>
      {found.comes > 0 && (
        <AppText>{`Brings ${pdfs(found.comes)} of manuals and guides that ${found.comes === 1 ? "isn't" : "aren't"} on this ${thisDevice}.`}</AppText>
      )}
      {found.missing > 0 && (
        <AppText tone="danger">
          {`${pdfs(found.missing)} of manuals and guides ${found.missing === 1 ? "isn't" : "aren't"} in this file or on this ${thisDevice}. Their links come back, and you can add the files again.`}
        </AppText>
      )}
    </>
  );
}

/** What restoring would do to the journal as it is now. */
function Changes({ preview }: { preview: BackupPreview }) {
  const { goes, gamesThatGo, comesBack, getsOlder, getsNewer, showsAgain, hidesAgain, isSame } = preview;
  const named = gamesThatGo.slice(0, 5).join(', ');
  const more = gamesThatGo.length - 5;
  const isNamed = goes || comesBack || getsOlder || getsNewer || showsAgain || hidesAgain;
  return (
    <>
      {isSame && <AppText>It matches your journal.</AppText>}
      {!isSame && !isNamed && (
        <AppText>
          Only small things are different, such as settings, the order of a list or what is deleted.
        </AppText>
      )}
      {comesBack && <AppText>{`Comes back: ${comesBack}.`}</AppText>}
      {getsOlder && <AppText>{`Changed since then, and goes back to how it was: ${getsOlder}.`}</AppText>}
      {getsNewer && <AppText>{`Different in the backup, and changes to that: ${getsNewer}.`}</AppText>}
      {hidesAgain > 0 && <AppText>{`Gets hidden: ${things(hidesAgain)}.`}</AppText>}
      {showsAgain > 0 && (
        <AppText tone="danger">
          {`Hidden now but not in the backup, so spoilers show again: ${things(showsAgain)}.`}
        </AppText>
      )}
      {goes && (
        <AppText tone="danger">
          {`Isn't in the backup, so it goes: ${goes}.${named ? ` Games: ${named}${more > 0 ? ` and ${more} more` : ''}.` : ''}`}
        </AppText>
      )}
      {preview.bringsDrafts && <AppText>What you were still writing comes back too.</AppText>}
      {preview.hasDrafts && (
        <AppText>
          You have something half written. It stays with the copy of your journal, and comes back with it.
        </AppText>
      )}
      {!onlyAdds(preview) && (
        <AppText variant="small">{`Your journal as it is now stays on this ${thisDevice} as a copy.`}</AppText>
      )}
    </>
  );
}

const things = (count: number) => (count === 1 ? '1 thing' : `${count} things`);

/** `isWorking` can take a while with many photos. */
function waitingWords(preview: BackupPreview, isWorking: boolean) {
  if (isWorking) return 'Restoring. Keep the app open.';
  if (hasAll(preview)) return 'You have all of this already.';
  return 'Nothing is restored yet. Tap the button to do it.';
}

/** Where a backup is safe when the device is lost. */
const elsewhere = isDesktop
  ? 'OneDrive or a USB stick'
  : `${isAndroid ? 'Google Drive' : 'iCloud Drive'} or your PC`;

/**
 * The page for saving the journal to a file and putting one back. Restoring replaces everything, so it goes
 * in steps: open the file, show what is in it, ask, keep a copy of the journal of now, and only then
 * replace it.
 */
export default function BackupScreen() {
  const journal = useJournal();
  const { backup, settings } = journal;
  const drafts = useDraftKeeper();
  const hidden = useHiddenCount();
  const lastBackup = useLastBackup();
  const pdfRoom = usePdfRoom();
  const withPdfs = useBackupPdfs();
  const setSwitch = useSwitchSetting();
  const offerUndo = useUndo();
  const [message, setMessage] = useState<Message | null>(null);
  const [place, setPlace] = useState<Place>('save');
  const [chosen, setChosen] = useState<{ source: BackupSource; preview: BackupPreview } | null>(null);
  /** Only looking at it. Restoring is one more tap away. */
  const [isCheck, setIsCheck] = useState(false);
  const [hasEarlier, setHasEarlier] = useState(hasSafetyCopy);
  const [isSharing, setIsSharing] = useState(false);
  const [working, setWorking] = useState(false);
  /** The page was opened with a file, from Files or a share sheet. */
  const [cameIn, setCameIn] = useState(false);
  const now = useToday();
  const [isDone, setIsDone] = useState(false);
  const busy = useRef(false);

  // All work of this page goes through here. Only one thing runs at a time, and its message shows in the
  // box where it was started.
  async function run(where: Place, action: () => Promise<Message | null>, failure: string) {
    if (busy.current) return;
    busy.current = true;
    setWorking(true);
    setMessage(null);
    setIsDone(false);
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

  // Only a large backup has room for them, and only a phone makes those.
  const hasPdfChoice = shareLarge !== null && Boolean(pdfRoom?.count);

  const save = () =>
    run(
      'save',
      async () => {
        // The time is saved first, so that it is in the backup too. If no file is made, the old time comes
        // back.
        const before = await settings.get('lastBackup');
        try {
          await settings.set('lastBackup', new Date().toISOString());
          const name = `journal-backup-${today()}`;
          const hasPdfs = withPdfs === true && hasPdfChoice;
          const isMade =
            shareLarge && (hasPdfs || (await backup.isLarge()))
              ? await shareLarge(name, (file) => backup.createLarge(file, { withPdfs: hasPdfs }))
              : await shareFile(name, 'json', await backup.create());
          if (!isMade) await settings.set('lastBackup', before ?? '');
        } catch (error) {
          await settings.set('lastBackup', before ?? '');
          throw error;
        }
        return null;
      },
      "The backup file wasn't made. Your journal is fine. Try again.",
    );

  const choose = (onlyLooks: boolean) =>
    run(
      onlyLooks ? 'save' : 'restore',
      async () => {
        setChosen(null);
        const source = await pickBackupFile();
        if (source === null) return { text: nothingPicked };
        const preview = await backup.preview(source);
        setIsCheck(onlyLooks);
        setChosen({ source, preview });
        noteChecked({
          madeAt: preview.createdAt,
          isSame: preview.isSame,
          missingPdfs: pdfRoom ? Math.max(0, pdfRoom.count - (preview.pdfs?.inFile ?? 0)) : 0,
        });
        return null;
      },
      "That file couldn't be opened. Your journal hasn't changed.",
    );

  /** What was typed just now belongs to the journal that goes, so it is saved with it first. */
  async function replace<T>(work: () => Promise<T>): Promise<T> {
    await drafts.settle();
    const result = await work();
    drafts.startOver();
    return result;
  }

  const restore = (source: BackupSource) =>
    run(
      'restore',
      async () => {
        const before = await replace(() => backup.restore(source, safetyCopies));
        dropOpened();
        setChosen(null);
        setIsDone(true);
        setHasEarlier(true);
        offerUndo('Restored the backup', async () => {
          await replace(() => backup.putBack(before));
          setIsDone(false);
        });
        return null;
      },
      "The backup wasn't restored. Your journal hasn't changed.",
    );

  // The same steps as for a file, for a copy the app made by itself.
  const chooseCopy = (read: () => Promise<BackupSource>) =>
    run(
      'restore',
      async () => {
        setChosen(null);
        const source = await read();
        setIsCheck(false);
        setChosen({ source, preview: await backup.preview(source) });
        return null;
      },
      "That copy couldn't be opened. Your journal hasn't changed.",
    );

  // A backup that was opened from Files or a share sheet ends up here.
  useOpenedFile(busy, (name) => {
    setCameIn(true);
    void run(
      'restore',
      async () => {
        setChosen(null);
        const source = await readOpened(name, readBackup);
        setIsCheck(false);
        setChosen({ source, preview: await backup.preview(source) });
        return null;
      },
      "That file couldn't be opened. Your journal hasn't changed.",
    );
  });

  // After "Go back to it": the file that was picked before is opened again.
  const takeUp = useEffectEvent(async () => {
    const source = leftBehind;
    if (source === null) return;
    leftBehind = null;
    await chooseCopy(async () => source);
  });
  // Home looks as if the backup was empty when its button was missed, so say what happened.
  const leave = useEffectEvent(() => {
    if (!chosen || isCheck || hasAll(chosen.preview) || working) return;
    const { source } = chosen;
    offerUndo(
      'The backup isn’t restored yet',
      async () => {
        leftBehind = source;
        router.push('/backup');
      },
      'Go back to it',
    );
  });
  useEffect(() => {
    void Promise.resolve().then(() => takeUp());
    return () => leave();
  }, []);

  const chooseEarlier = () =>
    run(
      'restore',
      async () => {
        await backup.settle(safetyCopies);
        const source = await readSafetyCopy();
        setIsCheck(false);
        if (source !== null) setChosen({ source, preview: await backup.preview(source) });
        return null;
      },
      "That copy couldn't be opened. Your journal hasn't changed.",
    );

  const dropEarlier = () =>
    run(
      'restore',
      async () => {
        await backup.settle(safetyCopies);
        await dropSafetyCopy();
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
      <AppText>Pick a backup file. You see what&apos;s in it before anything changes.</AppText>
      <Button label="Choose a backup file" kind="quiet" disabled={working} onPress={() => choose(false)} />
      {!isDesktop && !isAndroid && <AppText variant="small">{otherWay('backup')}</AppText>}
    </Panel>
  );

  const close = () => {
    if (!working) setChosen(null);
  };
  const popUp =
    chosen && isCheck ? (
      <PopUp
        title="This backup is whole"
        onCancel={close}
        buttons={
          <>
            <Button label="Done" onPress={close} />
            {!hasAll(chosen.preview) && (
              <Button label="See what restoring would do" kind="quiet" onPress={() => setIsCheck(false)} />
            )}
          </>
        }>
        <AppText>{`Every part of the file was read, and nothing in it is damaged. It was made ${describeDay(chosen.preview.createdAt, now).toLowerCase()}.`}</AppText>
        <SideBySide preview={chosen.preview} />
        <AppText>
          {chosen.preview.isSame
            ? 'It matches your journal, down to the last letter.'
            : 'Your journal isn’t the same any more. That is normal when you wrote something since.'}
        </AppText>
        <PdfNews preview={chosen.preview} />
        <AppText variant="small">Nothing was changed.</AppText>
      </PopUp>
    ) : chosen ? (
      <PopUp
        title="Restore this backup?"
        onCancel={close}
        buttons={
          <>
            {messageIn('restore') || (
              <AppText accessibilityLiveRegion="polite">{waitingWords(chosen.preview, working)}</AppText>
            )}
            <Button
              label={onlyAdds(chosen.preview) ? 'Restore this backup' : 'Replace my journal'}
              disabled={working}
              onPress={() => restore(chosen.source)}
            />
            <Button label="Cancel" kind="quiet" disabled={working} onPress={close} />
          </>
        }>
        <AppText>The file is whole. This is what is in it.</AppText>
        <Row label="Made" value={describeDay(chosen.preview.createdAt, now)} />
        <SideBySide preview={chosen.preview} />
        <Changes preview={chosen.preview} />
        <PdfNews preview={chosen.preview} />
      </PopUp>
    ) : isDone ? (
      <PopUp
        title="Backup restored"
        onCancel={() => setIsDone(false)}
        buttons={
          <>
            <Button label="Go to Home" onPress={() => router.dismissTo('/')} />
            <Button label="Stay here" kind="quiet" onPress={() => setIsDone(false)} />
          </>
        }>
        <AppText>Done. Your journal is now the one from the backup.</AppText>
      </PopUp>
    ) : null;

  return (
    <View style={styles.page}>
      <Screen>
        {isSharing && (
          <ShareAs
            document={async () => textDocument(await readableCopy(journal), { name: `journal-${today()}` })}
            onClose={() => setIsSharing(false)}
          />
        )}
        <BackLink onPress={() => leavePage('/more')} />
        <AppText variant="screenTitle">Backup and restore</AppText>

        {/* A file that was opened with the app is what the player came for. */}
        {cameIn && restoring}
        <Panel main label="Save a copy">
          {messageIn('save')}
          <AppText>
            Puts your games, notes and stopping points in one file. Keep it somewhere off this {thisDevice},
            such as {elsewhere}.
          </AppText>
          {hasPdfChoice && pdfRoom && (
            <>
              <SwitchRow
                label="With PDFs of manuals and guides"
                on={withPdfs}
                onChange={(on) => setSwitch('backupPdfs', on)}
              />
              <AppText variant="small">{`${pdfs(pdfRoom.count)}, ${describeSize(pdfRoom.bytes)}. Without them only their names and your place are saved.`}</AppText>
            </>
          )}
          <Button label="Save backup file" disabled={working} onPress={save} />
          {/* iOS doesn't say whether it was kept somewhere, so neither does this. */}
          {lastBackup !== undefined && (
            <Row label="Last file made" value={lastBackup ? describeDay(lastBackup, now) : 'None yet'} />
          )}
          <Button
            label="Check a backup file"
            accessibilityHint="Shows what is in it beside what is on this device. Nothing changes."
            kind="quiet"
            disabled={working}
            onPress={() => choose(true)}
          />
          {!hasPdfChoice && Boolean(pdfRoom?.count) && (
            <AppText variant="small">
              PDFs of manuals and guides are not in it. Keep those files somewhere too.
            </AppText>
          )}
          <AppText variant="small">
            {`It has everything in it, ${hidden ? 'hidden spoilers' : 'anything hidden'} and deleted things too. Anyone with the file can read it, and it only goes where you send it.`}
          </AppText>
        </Panel>

        {canBackUpByItself && <FolderBackupBox disabled={working} />}

        {!cameIn && restoring}

        <Panel label="Share your notes">
          <AppText>
            Your notes, characters, places and links as a PDF, text or Markdown file. Photos and anything
            hidden or deleted stay out. The app can&apos;t restore from it.
          </AppText>
          <Button
            label="Make a readable copy"
            kind="quiet"
            disabled={working}
            onPress={() => setIsSharing(true)}
          />
          <AppText variant="small">
            For a single game, tap ... at the top of its page, then Share notes. A single note has Share at
            its top.
          </AppText>
        </Panel>

        <AutoCopiesBox disabled={working} onPick={chooseCopy} />

        {hasEarlier && (
          <Panel label="Before the last restore">
            <AppText>{`The journal you replaced is still on this ${thisDevice}, in case you want it back.`}</AppText>
            <Button label="Look at it" kind="quiet" disabled={working} onPress={chooseEarlier} />
            <Button label="Delete that copy" kind="quiet" disabled={working} onPress={dropEarlier} />
          </Panel>
        )}

        {isOwnersCopy && !isDesktop && !isAndroid && (
          <Panel label="Another copy of the app">
            <LinkRow
              label="Move to the TestFlight app"
              about="Step by step, without losing anything"
              onPress={() => router.push('/move')}
            />
          </Panel>
        )}
      </Screen>
      {popUp}
    </View>
  );
}

const styles = StyleSheet.create({ page: { flex: 1 } });
