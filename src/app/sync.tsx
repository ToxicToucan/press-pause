/** Sync: the journal on all of the player's devices. */

import { setStringAsync } from 'expo-clipboard';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { ActionMessage, useAsyncAction } from '@/components/page/use-async-action';
import { PlayerPicture } from '@/components/player/player-picture';
import { KeptVersions } from '@/components/sync/kept-versions';
import { SetUpSync, type Joining } from '@/components/sync/set-up-sync';
import { BackLink } from '@/components/tabs/back-link';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { PopUp } from '@/components/ui/pop-up';
import { describeDay } from '@/domain/basics/dates';
import { saySync } from '@/domain/sync/words';
import { useJournal } from '@/state/journal-context';
import { useProfileName } from '@/state/preferences';
import { useSyncLink } from '@/state/records';
import {
  canSync,
  eraseSync,
  joinSync,
  keepsCopies,
  readSyncCode,
  settleReplaced,
  syncNow,
  turnSyncOff,
  useSync,
  whyNot,
} from '@/state/sync/sync';
import { useToday } from '@/state/today';
import { space } from '@/theme';

const sayTime = (at: string, now: Date) => {
  const day = describeDay(at, now);
  const time = new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${day.toLowerCase()} at ${time}`;
};

/** How the sync is doing. After a backup was restored it asks which journal counts. */
function Status() {
  const now = useToday();
  const journal = useJournal();
  const state = useSync();
  const { message, isWorking, run } = useAsyncAction((error) => whyNot(error, 'other'));
  const settle = (choice: 'keep' | 'back') =>
    void run(async () => {
      await settleReplaced(journal, choice);
      return null;
    });
  if (state.is === 'replaced') {
    return (
      <Panel main label="Which journal counts?">
        <AppText>
          You restored a backup here, so this device and your others don&apos;t say the same any more.
        </AppText>
        <ActionMessage message={message} />
        <Button
          label="Use this one everywhere"
          kind="outline"
          disabled={isWorking}
          onPress={() => settle('keep')}
        />
        <Button
          label="Get the synced one back"
          kind="outline"
          disabled={isWorking}
          onPress={() => settle('back')}
        />
        <AppText variant="small">
          {isWorking ? 'Working on it. Keep the app open.' : 'Until you choose, nothing goes in or out here.'}
        </AppText>
      </Panel>
    );
  }
  const { text, isProblem } = saySync(state, (at) => sayTime(at, now));
  return (
    <Panel main label="Sync is on">
      <AppText tone={isProblem ? 'danger' : undefined} accessibilityLiveRegion="polite">
        {isWorking ? 'Syncing…' : text}
      </AppText>
      <Button
        label="Sync now"
        kind="quiet"
        disabled={isWorking}
        onPress={() =>
          void run(async () => {
            await syncNow(journal);
            return null;
          })
        }
      />
      <AppText variant="small">
        It syncs by itself when you save, open or leave the app, and once a minute while it is open.
      </AppText>
    </Panel>
  );
}

/** The name and the pixel player, which show with or without sync. */
function Profile() {
  const name = useProfileName();
  return (
    <Panel label="Profile">
      <View style={styles.profile}>
        <PlayerPicture dot={5 / 3} />
        <View style={styles.name}>
          <AppText bold>{name || 'No name yet'}</AppText>
          <AppText variant="small">The same on all your devices. Nobody else sees it.</AppText>
        </View>
      </View>
      <Button label="Change name and look" kind="quiet" onPress={() => router.push('/player-look')} />
    </Panel>
  );
}

/** Shows the code another device needs. It stays covered until the player asks for it. */
function AddDevice() {
  const journal = useJournal();
  const [code, setCode] = useState<string | null>(null);
  const { message, run } = useAsyncAction("That didn't copy. Hold the code instead.");
  return (
    <Panel label="Add a device">
      <AppText>On the other one, open Options, Sync and type your code there.</AppText>
      {code ? (
        <>
          <AppText selectable variant="cardTitle">
            {code}
          </AppText>
          <ActionMessage message={message} />
          <Button
            label="Copy the code"
            kind="quiet"
            onPress={() =>
              void run(async () => {
                await setStringAsync(code);
                return { text: 'Copied.' };
              })
            }
          />
        </>
      ) : (
        <Button
          label="Show the code"
          kind="quiet"
          onPress={() => void run(async () => (setCode(await readSyncCode(journal)), null))}
        />
      )}
      <AppText variant="small">
        Anyone with the code can read and change your journal, so keep it like a password. Write it down
        somewhere safe. If you lose all your devices, it is the only way back in, and we can&apos;t look it
        up.
      </AppText>
    </Panel>
  );
}

/** Stops the sync on this device, or also erases the copy that is online. */
function TurnOff({ onErase }: { onErase: () => void }) {
  const journal = useJournal();
  const { message, isWorking, run } = useAsyncAction((error) => whyNot(error, 'other'));
  return (
    <Panel label="Stop syncing">
      <AppText>Your journal stays on this device either way.</AppText>
      <ActionMessage message={message} />
      <Button
        label={isWorking ? 'One moment…' : 'Turn off on this device'}
        kind="quiet"
        disabled={isWorking}
        onPress={() =>
          void run(async () => {
            await turnSyncOff(journal);
            return null;
          })
        }
      />
      <Button label="Delete the synced copy" kind="quiet" disabled={isWorking} onPress={onErase} />
    </Panel>
  );
}

/** Asked when there is a journal here already. */
function HowToJoin({ code, onClose }: Joining & { onClose: () => void }) {
  const journal = useJournal();
  const { message, isWorking, run } = useAsyncAction((error) => whyNot(error, 'join'));
  const join = (how: 'replace' | 'together') =>
    void run(async () => {
      await joinSync(journal, code, how);
      onClose();
      return null;
    });
  const close = () => {
    if (!isWorking) onClose();
  };
  return (
    <PopUp
      title="There are games here already"
      onCancel={close}
      buttons={
        <>
          {isWorking ? (
            <AppText accessibilityLiveRegion="polite">Getting your journal. Keep the app open.</AppText>
          ) : (
            <ActionMessage message={message} />
          )}
          <Button label="Put both together" disabled={isWorking} onPress={() => join('together')} />
          <Button
            label="Only keep the synced one"
            kind="quiet"
            disabled={isWorking}
            onPress={() => join('replace')}
          />
          <Button label="Cancel" kind="quiet" disabled={isWorking} onPress={close} />
        </>
      }>
      <AppText>
        Put both together adds what is here to your other devices. A game that is in both shows up twice, and
        you can delete one.
      </AppText>
      <AppText>
        {keepsCopies()
          ? 'Only keep the synced one replaces what is here. A copy of it stays in Backup on this device.'
          : 'Only keep the synced one replaces what is here, for good. Save a backup file first if you want to go back.'}
      </AppText>
    </PopUp>
  );
}

/** Asks once more before the copy that is online is erased. */
function EraseCopy({ onClose }: { onClose: () => void }) {
  const journal = useJournal();
  const { message, isWorking, run } = useAsyncAction((error) => whyNot(error, 'other'));
  const close = () => {
    if (!isWorking) onClose();
  };
  return (
    <PopUp
      title="Delete the synced copy?"
      onCancel={close}
      buttons={
        <>
          <ActionMessage message={message} />
          <Button
            label="Delete the synced copy"
            disabled={isWorking}
            onPress={() =>
              void run(async () => {
                await eraseSync(journal);
                onClose();
                return null;
              })
            }
          />
          <Button label="Cancel" kind="quiet" disabled={isWorking} onPress={close} />
        </>
      }>
      <AppText>
        All your devices stop syncing and keep the journal they have now. What a device hasn&apos;t sent yet
        stays only there. This can&apos;t be undone.
      </AppText>
    </PopUp>
  );
}

/** The page for the journal on several devices. What it shows depends on whether sync is there, off or on. */
export default function SyncScreen() {
  const isOn = useSyncLink();
  const [joining, setJoining] = useState<Joining | null>(null);
  const [isErasing, setIsErasing] = useState(false);
  let body: ReactNode = null;
  if (!canSync) {
    body = (
      <Panel main label="Not in this version">
        <AppText>This version of the app can&apos;t sync yet.</AppText>
      </Panel>
    );
  } else if (isOn === false) body = <SetUpSync onChoose={setJoining} />;
  else if (isOn) {
    body = (
      <>
        <Status />
        <AddDevice />
      </>
    );
  }
  return (
    <View style={styles.page}>
      <Screen>
        <BackLink onPress={() => leavePage('/more')} />
        <AppText variant="screenTitle">Sync</AppText>
        <KeptVersions />
        {body}
        <Profile />
        {canSync && isOn && <TurnOff onErase={() => setIsErasing(true)} />}
      </Screen>
      {joining && <HowToJoin {...joining} onClose={() => setJoining(null)} />}
      {isErasing && <EraseCopy onClose={() => setIsErasing(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  name: { flex: 1, gap: space.xs },
});
