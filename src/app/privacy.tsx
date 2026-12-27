import { router } from 'expo-router';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { privacyFor } from '@/domain/privacy';
import { hasLookup } from '@/state/lookup';

export default function PrivacyScreen() {
  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Privacy</AppText>
      {privacyFor(hasLookup).map(({ title, lines }, index) => (
        <Panel key={title} main={index === 0} label={title}>
          {lines.map((line) => (
            <AppText key={line}>{line}</AppText>
          ))}
        </Panel>
      ))}
    </Screen>
  );
}
