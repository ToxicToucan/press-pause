/** Cancel on a form, with a way back to what was written. */

import { router, useRoute, type Href } from 'expo-router';

import type { useDraft } from '@/state/drafts';

import { useUndo } from '@/components/ui/undo';

/** Turns the name of a page and what it was opened with into the way back to it. */
const hrefOf = ({ name, params }: { name: string; params?: object }) =>
  ({ pathname: `/${name}`, params }) as Href;

/**
 * Closes a form without saving. What was typed isn't kept for next time, but a tap on the message brings
 * the form back with all of it, because Cancel sits where a thumb can hit it.
 */
export function useCancel({ drop }: Pick<ReturnType<typeof useDraft>, 'drop'>, close: () => void) {
  const route = useRoute();
  const offer = useUndo();
  return () => {
    void drop().then((bringBack) => {
      if (!bringBack) return;
      offer(
        'Not saved',
        async () => {
          // The form that opens reads it, so it doesn't wait until it is written down.
          void bringBack();
          router.push(hrefOf(route));
        },
        'Go back to it',
      );
    });
    close();
  };
}
