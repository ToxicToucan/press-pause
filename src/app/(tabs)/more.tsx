import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { openGame } from '@/components/game-card';
import { Panel } from '@/components/panel';
import { Row } from '@/components/row';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { appInfo } from '@/config/app-info';
import {
  gamePictures,
  useBuzz,
  useCoverGlow,
  useEasyText,
  useGamePicture,
  useGames,
  useJournal,
  usePhotoRoom,
  useSampleGame,
  useSavedTheme,
  useTrash,
} from '@/state/journal-provider';
import { describeSize } from '@/domain/photo';
import { canDictate } from '@/state/dictation';
import { hasLookup } from '@/state/lookup';
import { latestSchemaVersion } from '@/storage/migrations';
import { addSampleGame } from '@/storage/sample';
import { choiceName } from '@/theme';

export default function MoreScreen() {
  const games = useGames();
  const deleted = useTrash();
  const room = usePhotoRoom();
  const choice = useSavedTheme();
  const picture = useGamePicture();
  const glow = useCoverGlow();
  const easy = useEasyText();
  const buzz = useBuzz();
  const sample = useSampleGame();
  const journal = useJournal();
  const offerUndo = useUndo();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function changeSample() {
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
  }

  return (
    <Screen>
      <AppText variant="screenTitle">More</AppText>

      <Panel label="Look">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Colors, ${choice ? choiceName(choice) : ''}`}
          onPress={() => router.push('/colors')}
          style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Row label="Colors" value={`${choice ? choiceName(choice) : ''} >`} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Game page, ${picture ? gamePictures[picture] : ''}`}
          onPress={() => router.push('/game-page')}
          style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Row label="Game page" value={`${picture ? gamePictures[picture] : ''} >`} />
        </Pressable>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="Glow on covers"
          accessibilityState={{ checked: glow }}
          aria-checked={glow}
          onPress={() => void journal.settings.set('coverGlow', glow ? 'off' : 'on')}
          style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Row label="Glow on covers" value={glow === undefined ? '' : glow ? 'On' : 'Off'} />
        </Pressable>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="Easy-to-read text"
          accessibilityHint="Swaps the pixel letters in notes and lists for plainer ones."
          accessibilityState={{ checked: easy }}
          aria-checked={easy}
          onPress={() => void journal.settings.set('easyText', easy ? 'off' : 'on')}
          style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Row label="Easy-to-read text" value={easy === undefined ? '' : easy ? 'On' : 'Off'} />
        </Pressable>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="Buzz"
          accessibilityHint="A light tap from the phone when you hold or tick something."
          accessibilityState={{ checked: buzz }}
          aria-checked={buzz}
          onPress={() => void journal.settings.set('buzz', buzz ? 'off' : 'on')}
          style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Row label="Buzz" value={buzz === undefined ? '' : buzz ? 'On' : 'Off'} />
        </Pressable>
      </Panel>

      <Panel label="Your journal">
        <Row label="Games saved" value={games ? String(games.length) : ''} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Collections"
          onPress={() => router.push('/collections')}
          style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Row label="Collections" value=">" />
        </Pressable>
        {room && room.count > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Photos, ${room.count}, ${describeSize(room.bytes)}`}
            onPress={() => router.push('/photos')}
            style={({ pressed }) => [
              { minHeight: 44, justifyContent: 'center' },
              pressed && { opacity: 0.6 },
            ]}>
            <Row label="Photos" value={`${room.count}, ${describeSize(room.bytes)} >`} />
          </Pressable>
        )}
        {canDictate && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voice memos"
            onPress={() => router.push('/voice-memos')}
            style={({ pressed }) => [
              { minHeight: 44, justifyContent: 'center' },
              pressed && { opacity: 0.6 },
            ]}>
            <Row label="Voice memos" value=">" />
          </Pressable>
        )}
        <Row label="Kept" value="On this phone only" />
        {deleted && deleted.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Deleted, ${deleted.length}`}
            onPress={() => router.push('/deleted')}
            style={({ pressed }) => [
              { minHeight: 44, justifyContent: 'center' },
              pressed && { opacity: 0.6 },
            ]}>
            <Row label="Deleted" value={`${deleted.length} >`} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Backup and restore"
          onPress={() => router.push('/backup')}
          style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Row label="Backup and restore" value=">" />
        </Pressable>
        <AppText variant="small">
          Deleting the app deletes your journal too, so save a backup file now and then.
        </AppText>
      </Panel>

      {sample !== undefined && (
        <Panel label="Try it out">
          <AppText variant="small">
            {sample
              ? 'Your own games stay as they are when you remove it.'
              : 'A made-up game with notes, places and characters in it, to look around in.'}
          </AppText>
          {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
          <Button
            label={sample ? 'Remove the sample game' : 'Add a sample game'}
            kind="quiet"
            disabled={busy}
            onPress={changeSample}
          />
        </Panel>
      )}

      <Panel label="About">
        <Row label={appInfo.name} value={appInfo.version} />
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
        <Row label="Journal format" value={String(latestSchemaVersion)} />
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
