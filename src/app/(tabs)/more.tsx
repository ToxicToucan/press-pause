/** Options. */

import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { isAndroid } from '@/config/phone';
import { AppText } from '@/components/ui/app-text';
import { BoxPage } from '@/components/page/box-page';
import { Button } from '@/components/ui/button';
import { openGame } from '@/components/library/game-card';
import { IconButton } from '@/components/ui/icon-button';
import { LinkRow } from '@/components/ui/link-row';
import { useLockName } from '@/components/options/lock-switch';
import { troubleWith } from '@/components/options/folder-backup-box';
import { Panel } from '@/components/page/panel';
import { NewSample } from '@/components/tour/sample-row';
import { useStartTour } from '@/components/tour/tour';
import { useUndo } from '@/components/ui/undo';
import { appInfo, isOwnersCopy } from '@/config/app-info';
import { isDesktop } from '@/config/desktop';
import { mainTabs } from '@/config/main-tabs';
import { describeDay } from '@/domain/basics/dates';
import { describeSize } from '@/domain/pictures/photo';
import { useLockIsOn } from '@/state/app-lock';
import { canDictate } from '@/state/dictation';
import { glance } from '@/state/glance';
import { canShareIn } from '@/state/files/share-files';
import { useJournal } from '@/state/journal-context';
import { hasLookup } from '@/state/lookup';
import { useFolderBackup } from '@/state/files/folder-backup';
import { canSync } from '@/state/sync/sync';
import { useSavedTheme, useTimed } from '@/state/preferences';
import {
  useGames,
  useKeptCount,
  useLastBackup,
  useSyncLink,
  usePhotoRoom,
  useSampleGame,
  useTrash,
  useUndescribed,
} from '@/state/records';
import { useToday } from '@/state/today';
import { addSampleGame } from '@/storage/sample';
import { choiceName } from '@/theme';

const boxes = {
  settings: 'Settings',
  games: 'Your games',
  files: 'Backup and files',
  help: 'Help',
};

/** Settings first, each on a page of its own, then what can be done with the journal. */
export default function MoreScreen() {
  const games = useGames();
  const deleted = useTrash();
  const lastBackup = useLastBackup();
  const folder = useFolderBackup();
  const lastCopy = 'last' in folder ? folder.last : null;
  const newest = [lastBackup, lastCopy].reduce((a, b) => (a && b ? (a > b ? a : b) : (a ?? b)), null);
  const now = useToday();
  const syncs = useSyncLink();
  const kept = useKeptCount();
  const room = usePhotoRoom();
  const undescribed = useUndescribed();
  const choice = useSavedTheme();
  const timed = useTimed();
  const lockName = useLockName();
  const isLocked = useLockIsOn();
  const sample = useSampleGame();
  const journal = useJournal();
  const offerUndo = useUndo();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const startTour = useStartTour();

  const changeSample = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (sample) {
        await journal.games.remove(sample.id);
        offerUndo('Removed the sample game', () => journal.games.restore(sample.id));
      } else {
        openGame(await addSampleGame(journal));
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BoxPage
      top={
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="screenTitle">{mainTabs.more}</AppText>
          <IconButton icon="search" label="Search" onPress={() => router.push('/search')} />
        </View>
      }
      name="options"
      order="optionBoxes"
      boxes={boxes}>
      {{
        settings: (
          <Panel label={boxes.settings}>
            <View>
              <LinkRow
                label="Look and feel"
                about={isDesktop ? 'Colors, text, sounds' : 'Colors, text, buzz, sounds'}
                value={choice && choiceName(choice)}
                onPress={() => router.push('/look')}
              />
              <LinkRow
                label={glance ? 'Timer and widget' : 'Timer'}
                about={
                  glance
                    ? `Session clock, ${isAndroid ? 'notification' : 'Island'}, Lock Screen`
                    : 'Session clock'
                }
                value={timed === undefined ? undefined : timed ? 'On' : 'Off'}
                onPress={() => router.push('/timer')}
              />
              <LinkRow
                label="Writing and listening"
                about={
                  isDesktop
                    ? 'Voice, talking, scripts'
                    : canDictate
                      ? 'Voice, memos, scripts, album'
                      : 'Voice, scripts'
                }
                onPress={() => router.push('/writing')}
              />
              <LinkRow
                label="Lock and privacy"
                about={lockName ? `Lock with ${lockName}` : 'Where your journal is kept'}
                value={lockName && (isLocked ? 'On' : 'Off')}
                onPress={() => router.push('/lock')}
              />
            </View>
          </Panel>
        ),
        games: (
          <Panel label={boxes.games} note={games && String(games.length)}>
            <View>
              <LinkRow label="What should I play?" onPress={() => router.push('/pick')} />
              <LinkRow label="Your year" onPress={() => router.push('/numbers')} />
              <LinkRow label="Collections" onPress={() => router.push('/collections')} />
              {hasLookup && undescribed && undescribed.length > 0 && (
                <LinkRow
                  label="Descriptions"
                  about="What your games are about"
                  value={`${undescribed.length} missing`}
                  onPress={() => router.push('/descriptions')}
                />
              )}
              {room && room.count > 0 && (
                <LinkRow
                  label="Photos"
                  value={`${room.count === 1 ? '1 picture' : `${room.count} pictures`}, ${describeSize(room.bytes)}`}
                  onPress={() => router.push('/photos')}
                />
              )}
            </View>
            {canShareIn && (
              <AppText variant="small">
                To bring in a picture or a web page from another app, tap Share there and pick {appInfo.name}.
                If it isn’t in the row of apps, tap More at the end of it.
              </AppText>
            )}
          </Panel>
        ),
        files: (
          <Panel label={boxes.files}>
            <View>
              <LinkRow
                label="Backup and restore"
                about={
                  troubleWith(folder)
                    ? 'Your backup folder needs a look'
                    : newest
                      ? `Last file made ${describeDay(newest, now).toLowerCase()}`
                      : undefined
                }
                onPress={() => router.push('/backup')}
              />
              {canSync && (
                <LinkRow
                  label="Sync"
                  about={kept ? 'Something changed on two devices' : 'Your journal on all your devices'}
                  value={syncs === undefined ? undefined : syncs ? 'On' : 'Off'}
                  onPress={() => router.push('/sync')}
                />
              )}
              <LinkRow
                label="Other apps"
                about="Excel, Steam, Playnite, Obsidian"
                onPress={() => router.push('/other-apps')}
              />
              {deleted && deleted.length > 0 && (
                <LinkRow
                  label="Deleted"
                  value={String(deleted.length)}
                  onPress={() => router.push('/deleted')}
                />
              )}
            </View>
            <AppText variant="small">
              {folder.is === 'off'
                ? 'Deleting the app deletes your journal too, so save a backup file now and then.'
                : 'Deleting the app deletes your journal too. Your backup folder keeps its copies.'}
            </AppText>
          </Panel>
        ),
        help: (
          <Panel label={boxes.help}>
            <View>
              <LinkRow
                label="Show me around"
                about="A short tour with a made-up game"
                onPress={() => void startTour()}
              />
              {isDesktop && (
                <LinkRow
                  label="Mouse and keyboard"
                  about="Shortcuts, and what a right click does"
                  onPress={() => router.push('/keys')}
                />
              )}
              {isOwnersCopy && !isDesktop && !isAndroid && (
                <LinkRow
                  label="Does it work?"
                  about="What still has to be tried on your iPhone"
                  onPress={() => router.push('/try-out')}
                />
              )}
              <LinkRow label="Report a problem" onPress={() => router.push('/report')} />
              <LinkRow
                label="About"
                about="Version and credits"
                value={appInfo.version}
                onPress={() => router.push('/about')}
              />
            </View>
            {sample !== undefined && (
              <>
                {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
                <Button
                  label={sample ? 'Remove the sample game' : 'Add a sample game'}
                  kind="quiet"
                  disabled={busy}
                  onPress={() => void changeSample()}
                />
                <AppText variant="small">
                  {sample
                    ? 'Your own games stay as they are when you remove it.'
                    : 'A made-up game with notes, characters, a map and more in it, to look around in.'}
                </AppText>
                <NewSample />
              </>
            )}
          </Panel>
        ),
      }}
    </BoxPage>
  );
}
