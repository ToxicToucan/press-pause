/** Tells the player, wherever they are, that something was changed on two devices at once. */

import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useUndo } from '@/components/ui/undo';
import { useKeptCount } from '@/state/records';

/** Nothing to see. Both versions are kept, so it only says where they are. */
export function SyncNews() {
  const count = useKeptCount();
  const offer = useUndo();
  const before = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (count === undefined) return;
    // What waited when the app opened is said in Options.
    if (before.current !== undefined && count > before.current) {
      const look = () => router.push('/sync');
      offer('Changed on two devices. Both are kept.', async () => look(), { label: 'Look', open: look });
    }
    before.current = count;
  }, [count, offer]);
  return null;
}
