/** The recap of a game. */

import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';
import { ListenButton } from '@/components/listen/read-aloud';
import { RecapLines } from '@/components/session/recap';
import { Screen } from '@/components/page/screen';
import { openListen, SessionRows, writeStop } from '@/components/session/session-list';
import { describeDay } from '@/domain/basics/dates';
import { openTimeline, updateGoing } from '@/components/journal/game-routes';
import { buildRecap } from '@/domain/sessions/recap';
import { useEntries, useGame, useGoings, usePlaces, useSessions } from '@/state/records';
import { useToday } from '@/state/today';

/** The recap on a page of its own: the last session, where to go next, and the sessions before. */
export default function RecapScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = useGame(id);
  const sessions = useSessions(id);
  const entries = useEntries(id);
  const places = usePlaces(id);
  const goings = useGoings(id);
  const now = useToday();
  const openGamePage = () => router.navigate({ pathname: '/game/[id]', params: { id } });
  if (!game || !sessions || !places || !entries || !goings) return <Screen />;

  const { session, latest, going, sections } = buildRecap(sessions, entries, places, goings);
  const others = sessions.filter(({ id: other }) => other !== session?.id && other !== latest?.id);

  return (
    <Screen>
      <BackLink onPress={() => leavePage(openGamePage)} />
      <View>
        <AppText variant="screenTitle">Recap</AppText>
        <AppText variant="small">{game.title}</AppText>
      </View>

      {!session && (
        <Panel main label="No stopping point yet">
          <AppText>
            {sections.length > 0
              ? "Here's what you've written so far. Next time you stop, leave yourself a line about where you are."
              : 'When you stop playing, leave yourself a line about where you are and what comes next. It shows up here.'}
          </AppText>
          <Button label="Write where I left off" onPress={() => writeStop(id)} />
        </Panel>
      )}

      {(sections.length > 0 || going) && (
        <Panel
          main={Boolean(session)}
          label={session ? 'Your notes' : 'So far'}
          note={latest ? describeDay(latest.playedAt, now) : undefined}>
          <RecapLines gameId={id} sections={sections} going={going} />
          <Button label="Update" kind="outline" small onPress={() => updateGoing(id)} />
          <ListenButton onPress={() => openListen(id)} />
        </Panel>
      )}
      {others.length > 0 && (
        <Panel
          list={others.length}
          label={session ? 'Earlier sessions' : 'Sessions'}
          note={String(others.length)}>
          <SessionRows gameId={id} sessions={others} />
        </Panel>
      )}
      <Button label="Timeline" kind="quiet" onPress={() => openTimeline(id)} />
      <Button label="Open game page" kind="quiet" onPress={openGamePage} />
    </Screen>
  );
}
