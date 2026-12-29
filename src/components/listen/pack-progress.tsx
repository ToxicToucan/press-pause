/** How far the download of a voice is. */

import { megabytes, voicePacks, type PackId } from '@/domain/listen/voice-packs';
import { usePackState, type PackState } from '@/state/listen/voice-files';

import { AppText } from '@/components/ui/app-text';
import { ProgressBar } from '@/components/ui/progress-bar';

/** Says what went wrong, and what can be done about it. */
export function PackProblem({ state }: { state: PackState }) {
  if (state.kind !== 'failed') return null;
  return (
    <AppText tone="danger" accessibilityLiveRegion="polite">
      {state.at === 'opening'
        ? `It arrived, but your phone couldn't get it ready. Check the space on your phone, close other apps and try again, or pick another voice. The reason: ${state.reason}`
        : "The download didn't finish. Check your connection and the space on your phone, then try again."}
    </AppText>
  );
}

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
