/** The backup that saves itself to a folder: picking one, how it is going, and stopping it. */

import { appInfo } from '@/config/app-info';
import { describeDay } from '@/domain/basics/dates';
import { folderCopiesKept } from '@/domain/files/folder-copies';
import {
  backUpToFolder,
  pickBackupFolder,
  stopFolderBackup,
  useFolderBackup,
  type FolderBackup,
} from '@/state/files/folder-backup';
import { useJournal } from '@/state/journal-context';
import { useToday } from '@/state/today';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';
import { Row } from '@/components/ui/row';
import { ActionMessage, useAsyncAction } from '@/components/page/use-async-action';

/** iOS often says the same when the player closes the picker and when a sideloaded app may not have the folder. */
const nothingCame = {
  cancelled:
    'No folder came. If you did tap Open, iOS didn’t let the app have it. That happens with sideloaded apps. Save a backup file by hand instead.',
  blocked:
    'iOS didn’t let the app have that folder. That happens with sideloaded apps. Save a backup file by hand instead.',
};

/** What is wrong with the folder, in words. Null while all is well. */
export function troubleWith(backup: FolderBackup): string | null {
  if (backup.is === 'lost') return 'Your backup folder can’t be reached. Pick it again, or another one.';
  if (backup.is === 'failed') {
    return `The last copy didn’t get into ${backup.folder}. Check that there is room left there. The app tries again by itself.`;
  }
  return null;
}

/** The box on the page for backups. */
export function FolderBackupBox({ disabled }: { disabled: boolean }) {
  const journal = useJournal();
  const backup = useFolderBackup();
  const now = useToday();
  const { message, isWorking, run } = useAsyncAction("That didn't work. Your journal is fine. Try again.");
  const isBusy = disabled || isWorking || backup.is === 'working';
  const pick = () =>
    void run(async () => {
      const problem = await pickBackupFolder(journal);
      return problem && { text: nothingCame[problem], problem: true };
    });
  const trouble = troubleWith(backup);
  return (
    <Panel label="By itself">
      <ActionMessage message={message} />
      {backup.is === 'off' ? (
        <>
          <AppText>
            {`Pick a folder once, such as one in iCloud Drive. After that ${appInfo.name} puts a fresh backup there by itself, once a day when something changed.`}
          </AppText>
          <Button label="Pick a folder" kind="quiet" disabled={isBusy} onPress={pick} />
        </>
      ) : (
        <>
          {trouble && <AppText tone="danger">{trouble}</AppText>}
          {backup.is !== 'lost' && <Row label="Folder" value={backup.folder} />}
          <Row label="Last copy" value={backup.last ? describeDay(backup.last, now) : 'None yet'} />
          {backup.is === 'working' && (
            <AppText accessibilityLiveRegion="polite">Making a copy. You can go on meanwhile.</AppText>
          )}
          {backup.is === 'lost' ? (
            <Button label="Pick a folder" disabled={isBusy} onPress={pick} />
          ) : (
            <Button
              label="Make one now"
              kind="quiet"
              disabled={isBusy}
              onPress={() =>
                void run(async () => {
                  await backUpToFolder(journal, { asked: true });
                  return null;
                })
              }
            />
          )}
          <Button
            label="Stop"
            accessibilityHint="Lets go of the folder. The copies in it stay."
            kind="quiet"
            disabled={isBusy}
            onPress={() =>
              void run(async () => {
                await stopFolderBackup();
                return { text: 'Stopped. The copies in the folder stay there.' };
              })
            }
          />
        </>
      )}
      <AppText variant="small">
        {`It keeps the newest ${folderCopiesKept} and only ever removes its own. Hidden and deleted things are in them too, and anyone who can open the folder can read them.`}
      </AppText>
    </Panel>
  );
}
