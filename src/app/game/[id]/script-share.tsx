/** Shares a script. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { Problem, useSave } from '@/components/page/form-screen';
import { GoneNotice } from '@/components/ui/missing-game';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { ShareAs, withoutHidden } from '@/components/sharing/share-as';
import { openTab } from '@/components/journal/game-routes';
import {
  notesOf,
  scriptDocument,
  scriptKinds,
  shareParts,
  sizeOfAll,
  type SharePart,
} from '@/domain/writing/script';
import { useJournal } from '@/state/journal-context';
import { useScriptChoices } from '@/state/preferences';
import { useGame, useScript } from '@/state/records';

const count = (number: number, one: string) => `${number} ${one}${number === 1 ? '' : 's'}`;

/** What goes in the file of a script. The file itself is made by the same menu as everywhere. */
export default function ScriptShareScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { scripts, settings } = useJournal();
  const game = useGame(id);
  const page = useScript(id);
  const choices = useScriptChoices();
  const { problem, run } = useSave();
  // Never remembered, so a spoiler can't go out because of last time.
  const [withHidden, setWithHidden] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  if (!game || !page || !choices) return <Screen />;

  const { script, notes } = page;
  const { speed, leavesOut } = choices;
  // Notes that were saved for the script but have no part yet.
  const waiting = notesOf(notes, null).length;
  const inParts = notes.length - waiting;
  const about: Record<SharePart, string> = {
    script: script
      ? `${count(script.parts.length, 'part')}, ${sizeOfAll(script, speed)}${scriptKinds[script.kind].isPoints ? '' : ' to say'}`
      : 'None yet',
    notes: inParts > 0 ? 'Under the part they belong to' : 'None yet',
    saved: waiting > 0 ? `${waiting} without a part yet` : 'None yet',
  };
  const labels: Record<SharePart, string> = {
    script: 'The script',
    notes: 'Notes to use',
    saved: 'Saved for the script',
  };
  const goes = notes.filter(({ partId }) => !leavesOut.includes(partId ? 'notes' : 'saved'));
  const hiding = goes.filter(({ hidesSome }) => hidesSome).length;
  const sharing = { gameTitle: game.title, speed, leavesOut };
  const isEmpty = scriptDocument(page, sharing).sections.length === 0 && !(withHidden && hiding > 0);
  const turn = (part: SharePart) => {
    const next = leavesOut.includes(part) ? leavesOut.filter((one) => one !== part) : [...leavesOut, part];
    void run(() => settings.set('scriptLeavesOut', next.join()));
  };
  return (
    <Screen>
      <BackLink onPress={() => leavePage(() => openTab(id, 'script'))} />
      <View>
        <AppText variant="screenTitle">Share script</AppText>
        <AppText variant="small">
          {page.scripts.length > 1 ? `${game.title}, ${script?.name}` : game.title}
        </AppText>
      </View>
      {!script && notes.length === 0 ? (
        <GoneNotice text="There is no script for this game yet." />
      ) : (
        <>
          <Panel main label="What goes in">
            <View>
              {shareParts.map((part) => (
                <CheckRow
                  key={part}
                  label={labels[part]}
                  about={about[part]}
                  checked={!leavesOut.includes(part)}
                  onPress={() => turn(part)}
                />
              ))}
              {hiding > 0 && (
                <CheckRow
                  label="Hidden spoilers"
                  about={`${count(hiding, 'note')} with something hidden`}
                  checked={withHidden}
                  onPress={() => setWithHidden(!withHidden)}
                />
              )}
            </View>
            <Problem text={problem} />
          </Panel>
          <Button label="Share" disabled={isEmpty} onPress={() => setIsSharing(true)} />
          <AppText variant="small">
            {isEmpty
              ? 'There is nothing to put in the file yet.'
              : 'As PDF, text or Markdown. Pictures stay in the app.'}
          </AppText>
        </>
      )}
      {isSharing && (
        <ShareAs
          document={async () =>
            scriptDocument(withHidden ? await scripts.findWhole(id) : await scripts.find(id), sharing)
          }
          note={hiding > 0 && !withHidden ? withoutHidden : undefined}
          onClose={() => setIsSharing(false)}
        />
      )}
    </Screen>
  );
}
