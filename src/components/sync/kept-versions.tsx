/** The box for words that were written on two devices at once, where the player picks which stay. */

import { useState } from 'react';
import { View } from 'react-native';

import { Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { useUndo } from '@/components/ui/undo';
import { useJournal } from '@/state/journal-context';
import { useKeptVersions } from '@/state/records';
import type { KeptChoice, KeptVersion } from '@/storage/sync-kept';
import { space } from '@/theme';

const said: Record<KeptChoice, string> = {
  use: 'Took the other version',
  both: 'Kept both',
  drop: 'Kept what your journal says',
};

/** Nothing when there is nothing to pick. */
export function KeptVersions() {
  const all = useKeptVersions();
  if (!all?.length) return null;
  // One at a time, so the buttons always belong to what is above them.
  const [next] = all;
  return (
    <Panel label="Changed on two devices" note={all.length > 1 ? `1 of ${all.length}` : undefined}>
      <OneKept key={next.id} kept={next} />
    </Panel>
  );
}

/** One thing that was changed on two devices, with both versions to choose from. */
function OneKept({ kept }: { kept: KeptVersion }) {
  const { sync } = useJournal();
  const offerUndo = useUndo();
  const { saving, problem, run } = useSave();
  const [shown, setShown] = useState<Pick<KeptVersion, 'other' | 'current'> | null>(null);
  const { other, current } = shown ?? kept;
  const isShut = kept.isHidden && !shown;
  const pick = (choice: KeptChoice) =>
    run(async () => offerUndo(said[choice], await sync.settleKept(kept.id, choice)));
  return (
    <>
      <AppText bold>{kept.game ? `${kept.game}. ${kept.part}` : kept.part}</AppText>
      {isShut ? (
        <>
          <AppText>Something about it is hidden, so the words are too.</AppText>
          <Button
            label="Show once"
            disabled={saving}
            onPress={() => run(async () => setShown(await sync.revealKept(kept.id)))}
          />
        </>
      ) : (
        <>
          <Words
            label="In your journal"
            text={kept.isGone ? 'Deleted on another device' : current || 'Nothing'}
          />
          <Words label="The other version" text={other || 'Nothing'} />
          <Button
            label={kept.isGone ? 'Keep it as a note' : 'Take the other version'}
            kind="outline"
            disabled={saving}
            onPress={() => pick('use')}
          />
          {kept.fitsBoth && (
            <Button label="Keep both" kind="quiet" disabled={saving} onPress={() => pick('both')} />
          )}
        </>
      )}
      <Button
        label={kept.isGone ? 'Leave it deleted' : 'Keep what my journal says'}
        kind="quiet"
        disabled={saving}
        onPress={() => pick('drop')}
      />
      <Problem text={problem} />
    </>
  );
}

/** One of the two versions, with a small heading. */
const Words = ({ label, text }: { label: string; text: string }) => (
  <View style={{ gap: space.xs }}>
    <AppText variant="small">{label}</AppText>
    <AppText selectable>{text}</AppText>
  </View>
);
