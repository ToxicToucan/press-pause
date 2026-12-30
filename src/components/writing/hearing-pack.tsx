/** Getting what types up speech on a PC. A phone brings its own, so nothing of this shows there. */

import { useSyncExternalStore } from 'react';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/progress-bar';
import { megabytes } from '@/domain/listen/voice-packs';
import { hearingPack } from '@/state/hearing-pack';
import type { PackState } from '@/state/pack-state';

const ready: PackState = { kind: 'ready' };
const never = () => () => undefined;

/** Always ready on a phone. */
export const useHearingState = (): PackState =>
  useSyncExternalStore(hearingPack?.subscribe ?? never, hearingPack?.state ?? (() => ready));

/** Under a box whose microphone was clicked before the download, and under Writing and listening. */
export function HearingDownload() {
  const state = useHearingState();
  if (!hearingPack) return null;
  const { bytes, get, stop } = hearingPack;
  const size = megabytes(bytes);
  if (state.kind === 'ready')
    return (
      <AppText variant="small" accessibilityLiveRegion="polite">
        Ready. Click a microphone and talk.
      </AppText>
    );
  if (state.kind === 'loading')
    return (
      <>
        <ProgressBar fraction={state.fraction} />
        <AppText variant="small">
          {megabytes(state.fraction * bytes)} of {size}
        </AppText>
        <Button label="Stop the download" kind="quiet" onPress={stop} />
      </>
    );
  return (
    <>
      <AppText variant="small">
        Your PC types up what you say by itself, in English, and nothing you say leaves it. It needs one
        download from Hugging Face first, a site that hosts such files.
      </AppText>
      {state.kind === 'failed' && (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          The download didn&apos;t finish. Check your connection and the space on your PC, then try again.
        </AppText>
      )}
      <Button label={`Download, ${size}`} kind="outline" onPress={() => void get()} />
    </>
  );
}
