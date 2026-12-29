/** Knows whether Home shows the running game, so nothing says it twice. */

import { usePathname } from 'expo-router';
import { createContext, use, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { mainPages } from '@/config/main-tabs';

type Shown = { onTabs: string | null; show: (gameId: string | null) => void };

const ShownContext = createContext<Shown>({ onTabs: null, show: () => undefined });

/** Remembers whose clock Home shows, so the bar of a session doesn't repeat it. */
export function ShownSessionProvider({ children }: PropsWithChildren) {
  const path = usePathname();
  const [tab, setTab] = useState<string | null>(null);
  const [gameId, show] = useState<string | null>(null);
  // Home stays Home under a menu or a form that opens on top of it, so nothing moves behind that.
  if (path !== tab && mainPages.includes(path)) setTab(path);
  const onTabs = tab === '/' ? gameId : null;
  const value = useMemo(() => ({ onTabs, show }), [onTabs]);
  return <ShownContext value={value}>{children}</ShownContext>;
}

/** The game whose clock the main tabs show on their own page right now. */
export const useSessionOnTabs = () => use(ShownContext).onTabs;

/** Put it on Home while the clock of this game shows there. */
export function ShowsSession({ gameId }: { gameId: string }) {
  const { show } = use(ShownContext);
  useEffect(() => {
    show(gameId);
    return () => show(null);
  }, [gameId, show]);
  return null;
}
