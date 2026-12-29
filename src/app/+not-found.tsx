/** The page for a link that leads nowhere. */

import { router } from 'expo-router';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { mainTabs } from '@/config/main-tabs';

/** For a link that leads nowhere, such as an old shortcut. */
export default function NotFoundScreen() {
  return (
    <Screen>
      <AppText variant="screenTitle">There is nothing here</AppText>
      <Panel main label="Lost page">
        <AppText>The link that opened the app doesn&apos;t lead to a page. Your journal is fine.</AppText>
        <Button label={`Go to ${mainTabs.index}`} onPress={() => router.dismissTo('/')} />
      </Panel>
    </Screen>
  );
}
