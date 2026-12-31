/** The form for a copy the player owns. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { leaveToGame } from '@/components/page/leave-page';
import { Button } from '@/components/ui/button';
import { CopyFields, typedCopy } from '@/components/game/copy-fields';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { parseReleaseYear, type Copy } from '@/domain/games/game';
import { useJournal } from '@/state/journal-context';
import { useCopies, useGame } from '@/state/records';

/** The page of one copy of a game, such as the one on disc. The game itself holds the first one. */
export default function CopyScreen() {
  const { id, copy: copyId } = useLocalSearchParams<{ id: string; copy?: string }>();
  const game = useGame(id);
  const copies = useCopies(id);
  if (!game || !copies) return <Screen />;
  const copy = copies.find((other) => other.id === copyId);
  return <CopyForm key={copy?.id} gameId={id} title={game.title} copy={copy} isOnly={copies.length < 2} />;
}

type Props = { gameId: string; title: string; copy?: Copy; isOnly: boolean };

/** The form itself. The only copy of a game can't be deleted, because that would be the game. */
function CopyForm({ gameId, title, copy, isOnly }: Props) {
  const { games } = useJournal();
  const offerUndo = useUndo();
  const [typed, setTyped] = useState(typedCopy(copy));
  const { saving, problem, run, clearProblem } = useSave();
  const close = () => leaveToGame(gameId);
  return (
    <FormScreen title={title} onCancel={close}>
      <Panel main label={copy ? 'Your copy' : 'Another copy'}>
        <CopyFields
          copy={typed}
          onChange={(part) => {
            setTyped({ ...typed, ...part });
            clearProblem();
          }}
        />
        <Problem text={problem} />
        <Button
          label="Save"
          disabled={saving}
          onPress={() =>
            run(async () => {
              const releaseYear = parseReleaseYear(typed.releaseYear);
              await games.saveCopy(gameId, copy?.id ?? null, { ...typed, releaseYear });
              close();
            })
          }
        />
      </Panel>
      {copy && !isOnly && (
        <Button
          label="Remove this copy"
          kind="quiet"
          disabled={saving}
          onPress={() =>
            run(async () => {
              await games.removeCopy(copy.id);
              offerUndo('Removed the copy', () => games.restoreCopy(copy.id));
              close();
            })
          }
        />
      )}
    </FormScreen>
  );
}
