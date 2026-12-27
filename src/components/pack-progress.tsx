import { megabytes, voicePacks, type PackId } from '@/domain/voice-packs';
import { usePackState } from '@/state/voice-files';

import { AppText } from './app-text';
import { ProgressBar } from './progress-bar';

/** How far a voice is on its way to the phone. */
export function PackProgress({ id }: { id: PackId }) {
  const state = usePackState(id);
  const { bytes } = voicePacks[id];
  if (state.kind === 'preparing')
    return (
      <AppText accessibilityLiveRegion="polite">
        Getting it ready for this phone. This happens once, and can take a minute.
      </AppText>
    );
  if (state.kind !== 'loading') return null;
  return (
    <>
      <ProgressBar fraction={state.fraction} />
      <AppText>
        {megabytes(state.fraction * bytes)} of {megabytes(bytes)}
      </AppText>
    </>
  );
}
