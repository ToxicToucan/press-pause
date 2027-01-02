/** Moving the journal from the sideloaded app to the one from TestFlight. Only in the owner's own copies. */

import { setStringAsync } from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { countLabels } from '@/components/options/side-by-side';
import { BackLink } from '@/components/tabs/back-link';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Row } from '@/components/ui/row';
import { appInfo } from '@/config/app-info';
import { describeDay } from '@/domain/basics/dates';
import { describePlayTime } from '@/domain/sessions/session';
import { useChecked } from '@/state/files/checked-backup';
import { useGames, useJournalCounts, useLastBackup, usePdfRoom } from '@/state/records';
import { useToday } from '@/state/today';
import { latestSchemaVersion } from '@/storage/migrations';
import type { JournalCounts } from '@/storage/backup';

/** The same app with another identifier is a second one to iOS, with a journal of its own. */
const copyId = `${appInfo.appId}.copy`;

const openBackup = () => router.push('/backup');

/**
 * One page with the whole move, in the only safe order. It doesn't tick anything off: the page can't see
 * the other app. It shows what this copy knows instead, and the old app is only deleted near the end.
 */
export default function MoveScreen() {
  const now = useToday();
  const counts = useJournalCounts();
  const games = useGames();
  const pdfs = usePdfRoom();
  const lastBackup = useLastBackup();
  const checked = useChecked();
  const [note, setNote] = useState<string | null>(null);
  if (!counts || !games) return <Screen />;

  const minutes = games.reduce((total, { playMinutes }) => total + (playMinutes ?? 0), 0);
  const copy = () =>
    void setStringAsync(copyId).then(
      () => setNote('Copied.'),
      () => setNote("That didn't copy. Hold the words above instead."),
    );
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/backup')} />
      <AppText variant="screenTitle">Move to TestFlight</AppText>

      <Panel main label="Don’t delete the old app yet">
        <AppText tone="danger">
          Deleting an app deletes its journal. The app from TestFlight can’t take the place of a sideloaded
          one, so the journal moves in a backup file. Delete nothing before step 5.
        </AppText>
        <AppText>Open this page in both apps, and compare the two boxes below.</AppText>
      </Panel>

      <Panel label="This copy of the app">
        <View>
          <Row label="Version" value={`${appInfo.version}${appInfo.build ? ` (${appInfo.build})` : ''}`} />
          <Row label="Journal format" value={String(latestSchemaVersion)} />
        </View>
        <AppText variant="small">
          A backup opens in an app with the same journal format, or a higher one. Never in one with a lower
          number. The number in brackets can differ.
        </AppText>
      </Panel>

      <Panel label="What this journal has">
        <View>
          {(Object.keys(countLabels) as (keyof JournalCounts)[]).map((name) => (
            <Row key={name} label={countLabels[name]} value={String(counts[name])} />
          ))}
          {pdfs && <Row label="PDFs" value={String(pdfs.count)} />}
          <Row label="Time played" value={describePlayTime(minutes)} />
        </View>
      </Panel>

      <Panel label="1. Save a backup">
        <AppText>
          In the old app, save a backup file to Files. Leave PDFs of manuals on, if you have any. Then put a
          second copy on your PC, or somewhere else that isn’t this phone.
        </AppText>
        <Row label="Last file made" value={lastBackup ? describeDay(lastBackup, now) : 'None yet'} />
        <Button label="Open Backup and restore" kind="quiet" onPress={openBackup} />
      </Panel>

      <Panel label="2. Check that file">
        <AppText>
          On the same page, tap Check a backup file and pick it. It should say that it is whole and matches
          your journal. If nothing comes after Open, hold the file in Files, tap Share and pick this app.
        </AppText>
        {checked && (
          <AppText tone={checked.isSame && checked.missingPdfs === 0 ? undefined : 'danger'}>
            {!checked.isSame
              ? 'The file you checked last differs from your journal. Save a new one.'
              : checked.missingPdfs > 0
                ? 'The file you checked last matches, but PDFs are missing in it. Save a new one with them.'
                : 'The file you checked last matches your journal.'}
          </AppText>
        )}
      </Panel>

      <Panel label="3. Try it in a second app">
        <AppText>
          In your sideloading tool, install the same IPA once more, with the identifier below and another
          name, such as Press Pause Copy. It is an app of its own with an empty journal. Yours stays as it is.
        </AppText>
        <AppText selectable>{copyId}</AppText>
        <Button label="Copy the identifier" kind="quiet" onPress={copy} />
        {note && (
          <AppText variant="small" accessibilityLiveRegion="polite">
            {note}
          </AppText>
        )}
        <AppText>Restore your backup there.</AppText>
      </Panel>

      <Panel label="4. Compare the two">
        <AppText>
          Open this page in the second app too. Every number under What this journal has should be the same.
          Look at a few games, photos, maps and manuals as well.
        </AppText>
        <AppText>Something is missing? Stop here. Nothing is lost, and the old app still has it all.</AppText>
      </Panel>

      <Panel label="5. Switch">
        <AppText>Only when everything matched:</AppText>
        <AppText>Save one last backup in the old app, check it, and put a copy on your PC.</AppText>
        <AppText>
          In TestFlight, look at the version that waits for you. It has to be as new as this one, or newer.
        </AppText>
        <AppText>Delete the old app. Install the one from TestFlight, and restore the backup in it.</AppText>
        <AppText>Keep the second app and the file until you have used the new one for a week or two.</AppText>
      </Panel>
    </Screen>
  );
}
