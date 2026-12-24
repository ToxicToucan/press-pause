import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { appInfo } from '@/config/app-info';
import { toFileName } from '@/domain/obsidian';
import { useJournal } from '@/state/journal-provider';
import { canPickVault, saveToVault, shareAsZip, type VaultResult } from '@/state/obsidian-files';

/** Mitch asked for the app's name here. It is only a folder name, and nothing finds its files by it. */
const folder = toFileName(appInfo.name);

type Place = 'vault' | 'zip';
type Message = { place: Place; text: string; problem?: boolean };

const files = (count: number) => (count === 1 ? '1 note' : `${count} notes`);

function describe({ games, written, kept, copied, vault, isVault }: VaultResult): string {
  return [
    written === 0
      ? 'Everything there was up to date already.'
      : `Done. ${games === 1 ? '1 game is' : `${games} games are`} in "${vault}".`,
    kept > 0 && `${files(kept)} you changed in Obsidian stayed as you left ${kept === 1 ? 'it' : 'them'}.`,
    copied > 0 &&
      `${files(copied)} changed here and in Obsidian. Yours ${copied === 1 ? 'is' : 'are'} next to the new one, with "(my changes)" in the name.`,
    !isVault &&
      `Obsidian hasn't used "${vault}" as a vault yet. If the notes don't show up, pick a folder under Obsidian, in On My iPhone or iCloud Drive. An iPhone only opens those.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** iOS says the same when the player closes the picker and when a sideloaded app may not have the folder. */
const nothingCame =
  'Nothing was saved. If you did tap Open, iOS kept the folder to itself, which happens to sideloaded apps. Make a ZIP below instead.';

export default function ObsidianScreen() {
  const journal = useJournal();
  const [message, setMessage] = useState<Message | null>(null);
  const [working, setWorking] = useState<Place | null>(null);
  const busy = useRef(false);

  async function run(place: Place, action: () => Promise<string | null>) {
    if (busy.current) return;
    busy.current = true;
    setWorking(place);
    setMessage(null);
    try {
      const text = await action();
      setMessage(text === null ? null : { place, text });
    } catch {
      setMessage({
        place,
        text: "That didn't finish. Your journal is fine. Try again, and check that there is room left.",
        problem: true,
      });
    } finally {
      busy.current = false;
      setWorking(null);
    }
  }

  const messageIn = (place: Place) =>
    message?.place === place && (
      <AppText tone={message.problem ? 'danger' : undefined} accessibilityLiveRegion="polite">
        {message.text}
      </AppText>
    );

  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Export to Obsidian</AppText>

      {canPickVault && (
        <Panel main label="Put it in your vault">
          {messageIn('vault')}
          <AppText>
            {`Adds a folder called ${folder} to your Obsidian vault. Every game, character, place and discovery becomes a note, and they link to each other.`}
          </AppText>
          <AppText>
            Pick your vault, under Obsidian in On My iPhone or iCloud Drive. Pick the Obsidian folder itself
            and this becomes a vault of its own.
          </AppText>
          <Button
            label={working === 'vault' ? 'Writing notes…' : 'Choose your vault'}
            disabled={working !== null}
            onPress={() =>
              run('vault', async () => {
                const result = await saveToVault(journal, folder);
                return result ? describe(result) : nothingCame;
              })
            }
          />
          <AppText variant="small">
            Do this again whenever you like, and the folder catches up. Notes you changed in Obsidian are
            never overwritten. What you write there doesn&apos;t come back into this app.
          </AppText>
        </Panel>
      )}

      <Panel main={!canPickVault} label={canPickVault ? 'Or as a ZIP' : 'As a ZIP'}>
        {messageIn('zip')}
        <AppText>{`Makes a ZIP with the same ${folder} folder.`}</AppText>
        <AppText>
          On this iPhone, tap Save to Files and pick your vault or the Obsidian folder. Then open the Files
          app and tap the ZIP to unpack it.
        </AppText>
        <AppText>
          On a computer, unpack it first. Then put the folder in your vault, or open it as a vault.
        </AppText>
        <Button
          label={working === 'zip' ? 'Making the ZIP…' : 'Make a ZIP'}
          kind="quiet"
          disabled={working !== null}
          onPress={() =>
            run('zip', async () => {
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
