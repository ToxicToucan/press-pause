/** All playthroughs of a game. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { Problem, useSave } from '@/components/page/form-screen';
import { LinkRow } from '@/components/ui/link-row';
import { Menu } from '@/components/ui/menu';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { SessionOpen } from '@/components/session/session-open';
import { StatusTag } from '@/components/library/status-tag';
import { useUndo } from '@/components/ui/undo';
import { writeRun } from '@/components/journal/game-routes';
import { formatDate, today } from '@/domain/basics/dates';
import { playStates } from '@/domain/games/game';
import { runTitle, type Run } from '@/domain/games/playthrough';
import { describePlayTime } from '@/domain/sessions/session';
import { useJournal } from '@/state/journal-context';
import { useGame, useRuns } from '@/state/records';

/** A playthrough in one line, such as "Open now · Playing · 12 hours". */
const describe = ({ isCurrent, playState, playMinutes, startedAt }: Run) =>
  [
    isCurrent && 'Open now',
    playStates[playState],
    playMinutes > 0 && describePlayTime(playMinutes),
    `since ${formatDate(today(new Date(startedAt)))}`,
  ]
    .filter(Boolean)
    .join(' · ');

/** Every time through a game. The rest of the app shows the one that is open here. */
export default function RunsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { playthroughs } = useJournal();
  const game = useGame(id);
  const runs = useRuns(id);
  const offerUndo = useUndo();
  const { saving, problem, run: save } = useSave();
  const [asked, setAsked] = useState<string | null>(null);
  const openGamePage = () => router.dismissTo({ pathname: '/game/[id]', params: { id } });
  if (!game || !runs) return <Screen />;

  const picked = runs.find((run) => run.id === asked);
  const switchTo = (run: Run) =>
    save(async () => {
      const before = runs.find(({ isCurrent }) => isCurrent);
      await playthroughs.switchTo(run.id);
      if (before) offerUndo(`Opened ${runTitle(run, runs)}`, () => playthroughs.switchTo(before.id));
      openGamePage();
    });
  const remove = (run: Run) =>
    save(async () => {
      await playthroughs.remove(run.id);
      offerUndo(`Deleted ${runTitle(run, runs)}`, () => playthroughs.restore(run.id, run.isCurrent));
    });

  return (
    <Screen>
      <BackLink onPress={() => leavePage(openGamePage)} />
      <View>
        <AppText variant="screenTitle">Playthroughs</AppText>
        <AppText variant="small">{game.title}</AppText>
      </View>
      <SessionOpen gameId={id} />
      <Panel
        main
        list={runs.length}
        label="Your playthroughs"
        note={runs.length > 1 ? String(runs.length) : undefined}>
        {runs.length === 0 && (
          <AppText tone="textMuted">Your first one starts when you write something down.</AppText>
        )}
        <Problem text={problem} />
        {runs.map((run) => (
          <LinkRow
            key={run.id}
            label={runTitle(run, runs)}
            about={describe(run)}
            picture={<StatusTag state={run.playState} />}
            onPress={() => setAsked(run.id)}
          />
        ))}
        <Button label="Start another" disabled={saving} onPress={() => writeRun(id)} />
      </Panel>
      <AppText variant="small">
        Each one has its own notes, characters, places, photos, achievements and progress. Pages and search
        only show the open one. The game&apos;s total time counts them all.
      </AppText>
      {picked && (
        <Menu
          title={runTitle(picked, runs)}
          items={[
            ...(picked.isCurrent ? [] : [{ label: 'Open this one', onPress: () => void switchTo(picked) }]),
            { label: 'Edit', onPress: () => writeRun(id, picked.id) },
            ...(runs.length > 1 ? [{ label: 'Delete', onPress: () => void remove(picked) }] : []),
          ]}
          onClose={() => setAsked(null)}
        />
      )}
    </Screen>
  );
}
