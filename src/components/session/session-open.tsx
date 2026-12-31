/** A notice that a session is still open. */

import { useOpenSessions } from '@/state/records';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';

import { useEndSession } from './end-session';
import { sessionWords } from './session-words';

/** Shown where an open session is in the way, because it can't move to another playthrough. */
export function SessionOpen({ gameId }: { gameId: string }) {
  const open = useOpenSessions();
  const endSession = useEndSession();
  if (!open?.includes(gameId)) return null;
  return (
    <Panel label="A session is open">
      <AppText>End it before you change playthroughs. Its time and goals stay in this one.</AppText>
      <Button label={sessionWords.end} kind="outline" onPress={() => void endSession(gameId)} />
    </Panel>
  );
}
