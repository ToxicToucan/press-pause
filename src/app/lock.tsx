/** Lock and privacy. */

import { router } from 'expo-router';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { thisDevice } from '@/config/desktop';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Line } from '@/components/ui/line';
import { LinkRow } from '@/components/ui/link-row';
import { LockSwitch } from '@/components/options/lock-switch';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { appLock } from '@/state/app-lock';
import { useSyncLink } from '@/state/records';

/** Who can open the journal, and where it is kept. */
export default function LockScreen() {
  const syncs = useSyncLink();
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Lock and privacy</AppText>
      {appLock && (
        <Panel main label="Lock">
          <LockSwitch />
        </Panel>
      )}
      <Panel label="Privacy">
        <View>
          <Line
            label="Your journal is kept"
            value={syncs ? 'On your devices' : `On this ${thisDevice} only`}
          />
          <LinkRow
            label="Privacy"
            about="What the app does with what you write"
            onPress={() => router.push('/privacy')}
          />
        </View>
      </Panel>
    </Screen>
  );
}
