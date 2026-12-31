/** The part of Options about other apps: what the journal can be brought to and from. */

import { router } from 'expo-router';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { BackLink } from '@/components/tabs/back-link';
import { AppText } from '@/components/ui/app-text';
import { LinkRow } from '@/components/ui/link-row';

/** Excel, Steam, Playnite and Obsidian. */
export default function OtherAppsScreen() {
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Other apps</AppText>
      <Panel main label="Bring in and take out">
        <View>
          <LinkRow
            label="Excel"
            about="Export and import, also from Steam and Playnite"
            onPress={() => router.push('/spreadsheet')}
          />
          <LinkRow
            label="Obsidian"
            about="Your notes as pages in a vault"
            onPress={() => router.push('/obsidian')}
          />
        </View>
      </Panel>
    </Screen>
  );
}
