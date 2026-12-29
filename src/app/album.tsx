/** The photos album. */

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { SwitchRow } from '@/components/ui/switch-row';
import { useTurn } from '@/components/ui/use-turn';
import { appInfo } from '@/config/app-info';
import { hasLookup } from '@/state/lookup';
import { usePhotoAlbum } from '@/state/preferences';
import { askForAlbum, canReachAlbum } from '@/state/pictures/photo-album';

/** Whether pictures go to an album in the iPhone's Photos too. */
export default function AlbumScreen() {
  const isOn = usePhotoAlbum();
  const turn = useTurn();
  /** The player said no, or picked only some photos. */
  const [refused, setRefused] = useState(false);
  const [canReach, setCanReach] = useState(true);
  // It can be changed in the iPhone's Settings in the meantime, or the journal came from another phone.
  useFocusEffect(
    useCallback(() => {
      const look = () =>
        void canReachAlbum().then(
          (can) => {
            setCanReach(can);
            if (can) setRefused(false);
          },
          () => undefined,
        );
      look();
      const listener = AppState.addEventListener('change', (state) => {
        if (state === 'active') look();
      });
      return () => listener.remove();
    }, []),
  );

  const change = async (on: boolean) => {
    const can = !on || (await askForAlbum().catch(() => false));
    setRefused(!can);
    if (on) setCanReach(can);
    if (can) turn('photoAlbum', on);
  };
  const isStuck = refused || (isOn && !canReach);

  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Photos album</AppText>
      <Panel main label="Album">
        <SwitchRow
          label="Save pictures to Photos too"
          hint={`They go to an album called ${appInfo.name}.`}
          on={isOn}
          waits
          onChange={(on) => void change(on)}
        />
        <AppText variant="small">
          {`Pictures you take, choose, paste or share into the app also go to an album called ${appInfo.name} in the Photos app. One that is in Photos already is put in the album, not copied.`}
        </AppText>
        {isStuck && (
          <>
            <AppText tone="danger" accessibilityLiveRegion="polite">
              An album needs full access to your photos. In the iPhone&apos;s Settings, tap Photos and pick
              Full Access.
            </AppText>
            <Button label="Open Settings" onPress={() => void Linking.openSettings()} />
          </>
        )}
      </Panel>
      <Panel label="Good to know">
        <AppText>
          The iPhone asks for full access to your photos, because no app can make an album without it.
        </AppText>
        <AppText>
          Pictures in Photos aren&apos;t covered by the app&apos;s lock, and iCloud Photos uploads them if you
          use that. They stay there when you delete them here.
        </AppText>
        <AppText variant="small">
          It starts with the next picture you add.{hasLookup && ' Covers from Look it up stay in the app.'}
        </AppText>
      </Panel>
    </Screen>
  );
}
