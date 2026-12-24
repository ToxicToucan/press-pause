import { router, useScrollToTop } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useRef, useState } from 'react';
import { Pressable, View, type ScrollViewInstance } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { openGame } from '@/components/game-card';
import { LinkRow } from '@/components/link-row';
import { LockSwitch } from '@/components/lock-switch';
import { Panel } from '@/components/panel';
import { Row } from '@/components/row';
import { NewSample } from '@/components/sample-row';
import { Screen } from '@/components/screen';
import { SwitchRow } from '@/components/switch-row';
import { openTime } from '@/components/timer';
import { useStartTour } from '@/components/tour';
import { useUndo } from '@/components/undo';
import { appInfo } from '@/config/app-info';
import { mainTabs } from '@/config/main-tabs';
import {
  gamePictures,
  useBuzz,
  useCoverGlow,
  useEasyText,
  useGamePicture,
  useGames,
  useJournal,
  useOutside,
  useTimed,
  usePhotoRoom,
  useSampleGame,
  useSavedTheme,
  useTrash,
} from '@/state/journal-provider';
import { describeSize } from '@/domain/photo';
import { canDictate } from '@/state/dictation';
import { glance } from '@/state/glance';
import { canShareIn } from '@/state/share-files';
import { hasLookup } from '@/state/lookup';
import { latestSchemaVersion } from '@/storage/migrations';
import { addSampleGame } from '@/storage/sample';
import { choiceName } from '@/theme';

/** Something to read, as tall as the rows that open something. */
const Line = (props: { label: string; value: string }) => (
  <View style={{ minHeight: 44, justifyContent: 'center' }}>
    <Row {...props} />
  </View>
);

export default function MoreScreen() {
  const scroller = useRef<ScrollViewInstance>(null);
  useScrollToTop(scroller);
  const games = useGames();
  const deleted = useTrash();
  const room = usePhotoRoom();
  const choice = useSavedTheme();
  const picture = useGamePicture();
  const glow = useCoverGlow();
  const easy = useEasyText();
  const buzz = useBuzz();
  const outside = useOutside();
  const timed = useTimed();
  const sample = useSampleGame();
  const journal = useJournal();
  const offerUndo = useUndo();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const startTour = useStartTour();

  async function attempt(action: () => Promise<unknown>) {
    setBusy(true);
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const changeSample = async () => {
    if (sample) {
      await journal.games.remove(sample.id);
      offerUndo('Removed the sample game', () => journal.games.restore(sample.id));
    } else {
      openGame(await addSampleGame(journal));
    }
  };
  const turn = (
    setting: 'coverGlow' | 'easyText' | 'buzz' | 'islandTimer' | 'namedWhenLocked',
    on: boolean,
  ) => void attempt(() => journal.settings.set(setting, on ? 'on' : 'off'));

  return (
    <Screen scroller={scroller}>
      <AppText variant="screenTitle">{mainTabs.more}</AppText>

      <Panel label="Look">
        <View>
          <LinkRow
            label="Colors"
            value={choice && choiceName(choice)}
            onPress={() => router.push('/colors')}
          />
          <LinkRow
            label="Game page"
            value={picture && gamePictures[picture]}
            onPress={() => router.push('/game-page')}
          />
          <SwitchRow label="Glow on covers" on={glow} onChange={(on) => turn('coverGlow', on)} />
          <SwitchRow
            label="Easy-to-read text"
            hint="Swaps the pixel letters in notes and lists for plainer ones."
            on={easy}
            onChange={(on) => turn('easyText', on)}
          />
          <SwitchRow
            label="Buzz on taps and holds"
            hint="A light tap from the phone when you hold or tick something."
            on={buzz}
            onChange={(on) => turn('buzz', on)}
          />
        </View>
      </Panel>

      <Panel label="Sessions">
        <SwitchRow
          label="Time my sessions"
          hint={
            timed === false
              ? 'Let’s play! and I’m done work without a clock. The time you already have stays.'
              : 'Let’s play! starts a clock, and I’m done stops it.'
          }
          on={timed}
          onChange={(on) =>
            void attempt(async () => {
              const forgotten = await journal.playTime.setTimed(on);
              if (forgotten) openTime(forgotten.gameId);
            })
          }
        />
      </Panel>

      {glance && (
        <Panel label="Outside the app">
          <View>
            {timed && (
              <SwitchRow
                label="Session timer in the Island"
                hint="It shows on the Lock Screen too."
                on={outside?.island}
                onChange={(on) => turn('islandTimer', on)}
              />
            )}
            {timed && outside?.island && (
              <SwitchRow
                label="Game's name on the Lock Screen"
                hint="Its picture shows too. Anyone who picks up your phone can see them."
                on={outside.named}
                onChange={(on) => turn('namedWhenLocked', on)}
              />
            )}
          </View>
          <AppText variant="small">
            {glance.canShare()
              ? 'There is a widget with your current game and what’s next. Hold an empty spot on the Home Screen, tap Edit, then Add Widget.'
              : 'The Home Screen widget can’t show your game here, because of the way this copy of the app was signed.'}
          </AppText>
          {canShareIn && (
            <AppText variant="small">
              Pictures, web pages and videos can come in from other apps. Tap Share there and pick{' '}
              {appInfo.name}. If it isn’t in the row of apps, tap More at the end of it.
            </AppText>
          )}
        </Panel>
      )}

      <Panel label="Your journal">
        <View>
          <Line label="Games saved" value={games ? String(games.length) : ''} />
          <LinkRow label="What should I play?" onPress={() => router.push('/pick')} />
          <LinkRow label="Your numbers" onPress={() => router.push('/numbers')} />
          <LinkRow label="Collections" onPress={() => router.push('/collections')} />
          {room && room.count > 0 && (
            <LinkRow
              label="Photos"
              value={`${room.count}, ${describeSize(room.bytes)}`}
              onPress={() => router.push('/photos')}
            />
          )}
          {canDictate && <LinkRow label="Voice memos" onPress={() => router.push('/voice-memos')} />}
          {deleted && deleted.length > 0 && (
            <LinkRow label="Deleted" value={String(deleted.length)} onPress={() => router.push('/deleted')} />
          )}
          <LinkRow label="Export to Obsidian" onPress={() => router.push('/obsidian')} />
          <LinkRow label="Backup and restore" onPress={() => router.push('/backup')} />
          <LinkRow label="Excel" about="Export and import" onPress={() => router.push('/spreadsheet')} />
          <Line label="Where it’s kept" value="On this phone only" />
        </View>
        <LockSwitch />
        <AppText variant="small">
          Deleting the app deletes your journal too, so save a backup file now and then.
        </AppText>
      </Panel>

      {sample !== undefined && (
        <Panel label="Try it out">
          <AppText variant="small">
            {sample
              ? 'Your own games stay as they are when you remove it.'
              : 'A made-up game with notes, characters, a map and more in it, to look around in.'}
          </AppText>
          {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
          <Button
            label="Show me around"
            kind="quiet"
            disabled={busy}
            accessibilityHint="A short tour with the made-up game. You can stop it at any step."
            onPress={() => void startTour()}
          />
          <Button
            label={sample ? 'Remove the sample game' : 'Add a sample game'}
            kind="quiet"
            disabled={busy}
            onPress={() => attempt(changeSample)}
          />
          <NewSample />
        </Panel>
      )}

      <Panel label="About">
        <View>
          <Line label={appInfo.name} value={appInfo.version} />
          {hasLookup && (
            <Pressable
              accessibilityRole="link"
              onPress={() => void openBrowserAsync('https://www.igdb.com').catch(() => undefined)}
              style={({ pressed }) => [
                { minHeight: 44, justifyContent: 'center' },
                pressed && { opacity: 0.6 },
              ]}>
              <Row label="Game data from" value="IGDB.com >" />
            </Pressable>
          )}
          <LinkRow label="Report a problem" onPress={() => router.push('/report')} />
          <LinkRow label="Privacy" onPress={() => router.push('/privacy')} />
          <LinkRow label="Credits" about="Whose work is in the app" onPress={() => router.push('/credits')} />
          <Line label="Journal format" value={String(latestSchemaVersion)} />
        </View>
        {appInfo.isExpoGo && (
          <AppText variant="small">
            This is a test build running in Expo Go. It needs your PC to open. Once it&apos;s open, adding and
            reading games works without a connection.
          </AppText>
        )}
      </Panel>
    </Screen>
  );
}
