/** The form for a playthrough. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { SessionOpen } from '@/components/session/session-open';
import { useUndo } from '@/components/ui/undo';
import { runKinds, type Run, type RunKind } from '@/domain/games/playthrough';
import { useJournal } from '@/state/journal-context';
import { useGame, useLinks, useRuns } from '@/state/records';
import { space } from '@/theme';

/** The form to begin another playthrough, or to rename one. */
export default function RunFormScreen() {
  const { id, run: runId } = useLocalSearchParams<{ id: string; run?: string }>();
  const game = useGame(id);
  const runs = useRuns(id);
  const links = useLinks(id);
  if (!game || !runs || !links) return <Screen />;
  const run = runs.find((other) => other.id === runId);
  const hasLinks = links.some(({ personId, placeId, entryId }) => !personId && !placeId && !entryId);
  return <RunForm key={run?.id} gameId={id} title={game.title} run={run} hasLinks={hasLinks} />;
}

type Props = { gameId: string; title: string; run?: Run; hasLinks: boolean };

/** The form itself. Starting one puts the journal of now aside, and nothing in it is lost. */
function RunForm({ gameId, title, run, hasLinks }: Props) {
  const { playthroughs } = useJournal();
  const offerUndo = useUndo();
  const { saving, problem, run: save, clearProblem } = useSave();
  const [kind, setKind] = useState<RunKind>(run?.kind ?? 'replay');
  const [name, setName] = useState(run?.name ?? '');
  const [keepLinks, setKeepLinks] = useState(false);
  const gamePage = { pathname: '/game/[id]', params: { id: gameId } } as const;
  const close = () => leavePage(gamePage);
  // There is only one first playthrough, so a new one is never offered that kind.
  const kinds = (Object.keys(runKinds) as RunKind[]).filter((one) => run || one !== 'first');

  const submit = () =>
    save(async () => {
      if (run) {
        await playthroughs.edit(run.id, { kind, name });
        close();
        return;
      }
      const { id, before } = await playthroughs.start(gameId, { kind, name, keepLinks });
      offerUndo('Started another playthrough', () => playthroughs.remove(id, before));
      router.dismissTo(gamePage);
    });

  return (
    <FormScreen title={title} onCancel={close}>
      {!run && <SessionOpen gameId={gameId} />}
      <Panel main label={run ? 'Playthrough' : 'Another playthrough'}>
        {!run && (
          <AppText>
            You start with an empty journal, so nothing from before gives anything away. Everything you wrote
            stays, and you can go back to it any time.
          </AppText>
        )}
        <View style={{ gap: space.xs }}>
          <AppText variant="small">What kind</AppText>
          <Chips accessibilityRole="radiogroup">
            {kinds.map((one) => (
              <Chip
                key={one}
                role="radio"
                label={runKinds[one]}
                selected={kind === one}
                onPress={() => setKind(one)}
              />
            ))}
          </Chips>
        </View>
        <Field
          label="Name, if you want one"
          placeholder="Such as No deaths"
          value={name}
          onChangeText={(text) => {
            clearProblem();
            setName(text);
          }}
        />
        {!run && hasLinks && (
          <CheckRow
            label="Bring my links"
            about="The wikis, guides and videos saved for the whole game"
            checked={keepLinks}
            onPress={() => setKeepLinks(!keepLinks)}
          />
        )}
        <Problem text={problem} />
        <Button label={run ? 'Save' : 'Start'} disabled={saving} onPress={submit} />
      </Panel>
    </FormScreen>
  );
}
