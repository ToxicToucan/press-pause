/** Siri and the Action button: what can be said, and how to put one on a button. */

import { openURL } from 'expo-linking';
import { useState } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { BackLink } from '@/components/tabs/back-link';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { appInfo } from '@/config/app-info';
import { askedOutside } from '@/domain/app/asked-outside';
import { space } from '@/theme';

const steps = [
  'Open the iPhone’s Settings, then Action Button.',
  'Swipe to Shortcut and tap Choose a Shortcut.',
  `Find ${appInfo.name} and pick one.`,
];

/** What Siri and the Action button can do here. */
export default function SiriScreen() {
  const [failed, setFailed] = useState(false);
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Siri and the Action button</AppText>
      <Panel main label="Say to Siri">
        <View style={{ gap: space.sm }}>
          {Object.values(askedOutside).map(({ say, does }) => (
            <View key={say} accessible>
              <AppText>{`“${say} in ${appInfo.name}”`}</AppText>
              <AppText variant="small">{does}</AppText>
            </View>
          ))}
        </View>
        <AppText variant="small">
          It is about the game you’re playing now. The app opens for it, and with the lock on it asks first.
          Siri never gets anything from your journal.
        </AppText>
      </Panel>
      <Panel label="On the Action button">
        {steps.map((step, index) => (
          <AppText key={step}>{`${index + 1}. ${step}`}</AppText>
        ))}
        <AppText variant="small">
          The same ones are in the Shortcuts app, for the Home Screen, Control Center or Back Tap.
        </AppText>
        <Button
          label="Open Shortcuts"
          kind="quiet"
          onPress={() =>
            void openURL('shortcuts://').then(
              () => setFailed(false),
              () => setFailed(true),
            )
          }
        />
        {failed && <AppText tone="danger">Shortcuts isn’t on this iPhone.</AppText>}
      </Panel>
    </Screen>
  );
}
