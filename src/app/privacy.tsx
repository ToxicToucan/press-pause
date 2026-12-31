/** What the app does with what is written in it. */

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { isAndroid } from '@/config/phone';
import { privacyFor } from '@/domain/app/privacy';
import { hasLookup } from '@/state/lookup';
import { canSync } from '@/state/sync/sync';

/** What happens with the player's data. The words come from one place that knows what this build can do. */
export default function PrivacyScreen() {
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Privacy</AppText>
      {privacyFor({ hasLookup, canSync, isAndroid }).map(({ title, lines }, index) => (
        <Panel key={title} main={index === 0} label={title}>
          {lines.map((line) => (
            <AppText key={line}>{line}</AppText>
          ))}
        </Panel>
      ))}
    </Screen>
  );
}
