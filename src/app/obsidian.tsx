/** Notes for Obsidian. */

import { isDesktop } from '@/config/desktop';
import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { SwitchRow } from '@/components/ui/switch-row';
import { appInfo } from '@/config/app-info';
import { toFileName } from '@/domain/files/obsidian';
import { sayVault } from '@/domain/files/vault-words';
import { useJournal } from '@/state/journal-context';
import { shareAsZip } from '@/state/files/obsidian-files';
import { canKeepVault, checkVault, turnVaultOff, turnVaultOn, useVault } from '@/state/files/vault';

/** Mitch asked for the app's name here. It is only a folder name, and nothing finds its files by it. */
const folder = toFileName(appInfo.name);

type Message = { text: string; problem?: boolean };

/** iOS often says the same when the player closes the picker and when a sideloaded app may not have the folder. */
const nothingCame = {
  cancelled: isDesktop
    ? 'No folder was picked, so nothing was changed.'
    : 'No folder came, so nothing was changed. If you did tap Open, iOS kept the folder to itself. It does that to sideloaded apps, and not to ones from TestFlight or the App Store.',
  blocked:
    'iOS kept the folder to itself, so nothing was changed. It does that to sideloaded apps, and not to ones from TestFlight or the App Store.',
};

/** Does one thing at a time, and says what came of it. */
function useWork(failed: string) {
  const [message, setMessage] = useState<Message | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const busy = useRef(false);
  async function run(action: () => Promise<Message | null>) {
    if (busy.current) return;
    busy.current = true;
    setIsWorking(true);
    setMessage(null);
    try {
      setMessage(await action());
    } catch {
      setMessage({ text: failed, problem: true });
    } finally {
      busy.current = false;
      setIsWorking(false);
    }
  }
  return { message, isWorking, run };
}

const Said = ({ message }: { message: Message | null }) =>
  message && (
    <AppText tone={message.problem ? 'danger' : undefined} accessibilityLiveRegion="polite">
      {message.text}
    </AppText>
  );

function KeepNotes() {
  const journal = useJournal();
  const vault = useVault();
  const { message, isWorking, run } = useWork("That didn't work. Your notes are safe in the app. Try again.");
  const isOn = vault.is !== 'off';
  const pick = () =>
    run(async () => {
      const problem = await turnVaultOn(journal);
      return problem && { text: nothingCame[problem], problem: true };
    });
  const turn = (on: boolean) => {
    if (on) return void pick();
    void run(async () => {
      const { isUpToDate } = await turnVaultOff(journal);
      return {
        text: isUpToDate
          ? 'Off. All your notes are in the app, and the files stay in your vault.'
          : 'Off. Your notes are in the app. Not every file in the folder could be read, so some of what you wrote in Obsidian lately may only be in its files. They stay there.',
      };
    });
  };
  const status = sayVault(vault);
  return (
    <Panel main label="Keep notes in Obsidian">
      <SwitchRow
        label="Keep notes in Obsidian"
        hint="Asks for your vault first."
        on={isOn}
        waits
        onChange={turn}
      />
      <Said message={message} />
      {isOn && !isWorking && (
        <AppText tone={status.isProblem ? 'danger' : undefined} accessibilityLiveRegion="polite">
          {status.text}
        </AppText>
      )}
      {isWorking && <AppText accessibilityLiveRegion="polite">Working on it…</AppText>}
      {!isOn && !message && (
        <>
          <AppText>
            {`Your notes become files in a folder called ${folder} in your vault. Write in the app or in Obsidian, and the other one catches up when you open this app. New games get their own folder.`}
          </AppText>
          {isDesktop ? (
            <AppText>Pick the folder of your vault.</AppText>
          ) : (
            <AppText>Pick your vault, under Obsidian in On My iPhone or iCloud Drive.</AppText>
          )}
        </>
      )}
      {status.button && (
        <Button
          label={status.button}
          kind={status.isProblem ? undefined : 'quiet'}
          disabled={isWorking || vault.is === 'working'}
          onPress={() => {
            if (vault.is === 'lost') return void pick();
            void run(async () => {
              await checkVault(journal, { startsOver: vault.is === 'gone' });
              return null;
            });
          }}
        />
      )}
      <AppText variant="small">
        The app always keeps a copy of its own. A note that changed in both places is kept twice, and a file
        that goes missing never deletes a note here. To-dos, maps and play time stay in the app, and Obsidian
        shows them to read.
      </AppText>
    </Panel>
  );
}

export default function ObsidianScreen() {
  const journal = useJournal();
  const { message, isWorking, run } = useWork(
    "That didn't finish. Your journal is fine. Try again, and check that there is room left.",
  );
  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Obsidian</AppText>
      {canKeepVault && <KeepNotes />}
      <Panel main={!canKeepVault} label="A copy as a ZIP">
        <Said message={message} />
        <AppText>
          Every game, character, place and note as a page that Obsidian can read. What you change in this copy
          doesn&apos;t come back into the app.
        </AppText>
        {!isDesktop && (
          <AppText>
            On this iPhone, tap Save to Files and pick your vault or the Obsidian folder. Then open the Files
            app and tap the ZIP to unpack it.
          </AppText>
        )}
        <AppText>
          {isDesktop ? 'Unpack' : 'On a computer, unpack'} it first. Then put the folder in your vault, or
          open it as a vault.
        </AppText>
        <Button
          label={isWorking ? 'Making the ZIP…' : 'Make a ZIP'}
          kind="quiet"
          disabled={isWorking}
          onPress={() =>
            run(async () => {
              await shareAsZip(journal, folder);
              return null;
            })
          }
        />
        <AppText variant="small">
          A ZIP doesn&apos;t know what you changed in Obsidian. Unpacking a newer one over the folder replaces
          your changes on a computer, and makes a second folder on an iPhone.
        </AppText>
      </Panel>
      <Panel label="What's in it">
        <AppText>
          Your notes, photos and maps. Whatever you hid or deleted stays out. For a game with several
          playthroughs, only the current one is in it.
        </AppText>
        <AppText variant="small">
          This isn&apos;t a backup and can&apos;t be restored from. Keep a backup file too.
        </AppText>
      </Panel>
    </Screen>
  );
}
