/** A warning when what is being written can't be saved. */

import { thisDevice } from '@/config/desktop';
import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useDraftTrouble } from '@/state/drafts';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Panel } from './panel';

const words = `Your ${thisDevice} isn’t saving what you type`;

/** Says so before the player leaves, because closing the app now would lose it. */
export function DraftTrouble() {
  const trouble = useDraftTrouble();
  const isShown = trouble !== null;
  useEffect(() => {
    if (isShown) AccessibilityInfo.announceForAccessibility(words);
  }, [isShown]);
  if (!trouble) return null;
  return (
    <Panel label="Not saved yet">
      <AppText tone="danger">{`${words}. It may be full. Keep the app open and make some room, or copy your text somewhere safe. It keeps trying by itself.`}</AppText>
      <Button label="Try again" kind="quiet" onPress={trouble.retry} />
    </Panel>
  );
}
