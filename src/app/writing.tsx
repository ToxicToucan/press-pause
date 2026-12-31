/** The part of Options about writing and listening: a line for each page. */

import { router } from 'expo-router';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { BackLink } from '@/components/tabs/back-link';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { LinkRow } from '@/components/ui/link-row';
import { HearingDownload, useHearingState } from '@/components/writing/hearing-pack';
import { megabytes } from '@/domain/listen/voice-packs';
import { hearingPack } from '@/state/hearing-pack';
import { canDictate } from '@/state/dictation';
import { canUseAlbum } from '@/state/pictures/photo-album';
import { usePhotoAlbum, useScripts } from '@/state/preferences';

/** What is written, said and read aloud. */
export default function WritingScreen() {
  const writesScripts = useScripts();
  const album = usePhotoAlbum();
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Writing and listening</AppText>
      <Panel main label="Settings">
        <View>
          <LinkRow
            label="Listen's voice"
            about="Voice, speed, saying names"
            onPress={() => router.push('/voice')}
          />
          {canDictate && !hearingPack && (
            <LinkRow
              label="Voice memos"
              about="Start one with a shortcut"
              onPress={() => router.push('/voice-memos')}
            />
          )}
          <LinkRow
            label="Scripts"
            about="For a review or a video essay"
            value={writesScripts === undefined ? undefined : writesScripts ? 'On' : 'Off'}
            onPress={() => router.push('/scripts')}
          />
          {canUseAlbum && (
            <LinkRow
              label="Photos album"
              about="Pictures in the Photos app too"
              value={album === undefined ? undefined : album ? 'On' : 'Off'}
              onPress={() => router.push('/album')}
            />
          )}
        </View>
      </Panel>
      <Hearing />
    </Screen>
  );
}

/** Only on a PC, where talking instead of typing needs a download. */
function Hearing() {
  const { kind } = useHearingState();
  if (!hearingPack) return null;
  const { bytes, remove } = hearingPack;
  return (
    <Panel label="Talk instead of typing">
      <HearingDownload />
      {kind === 'ready' && (
        <Button label={`Remove, frees ${megabytes(bytes)}`} kind="quiet" onPress={remove} />
      )}
    </Panel>
  );
}
