/** Opens the page for what other apps shared. */

import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { lookForShared, onShareLink } from '@/state/files/share-box';

const page = '/shared';

/** Opens the page for what other apps shared, when the app starts, comes back, or is opened from a share sheet. */
export function ShareOpener() {
  const path = usePathname();
  const at = useRef(path);
  useEffect(() => {
    at.current = path;
  }, [path]);

  useEffect(() => {
    // One look at a time, or two of them would open the page twice.
    let looking: Promise<void> = Promise.resolve();
    const look = () => {
      looking = looking.then(async () => {
        if (!(await lookForShared()) || at.current === page) return;
        at.current = page;
        router.push(page);
      });
    };
    look();
    const stop = onShareLink(look);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') look();
    });
    return () => {
      stop();
      listener.remove();
    };
  }, []);
  return null;
}
