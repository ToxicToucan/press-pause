/** What the page of the sync shows before it is on: starting it, or joining with a code. */

import { useState } from 'react';

import { Panel } from '@/components/page/panel';
import { ActionMessage, useAsyncAction } from '@/components/page/use-async-action';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { readCode } from '@/domain/sync/code';
import { useJournal } from '@/state/journal-context';
import { joinSync, startSync, whyNot } from '@/state/sync/sync';

/** A code that needs a choice first, because there is a journal here already. */
export type Joining = { code: string };

/** The first page of the sync: join with a code from another device, or start on this one. */
export function SetUpSync({ onChoose }: { onChoose: (joining: Joining) => void }) {
  const journal = useJournal();
  const [code, setCode] = useState('');
  const [invite, setInvite] = useState('');
  const joins = useAsyncAction((error) => whyNot(error, 'join'));
  const starts = useAsyncAction((error) => whyNot(error, 'start'));
  const isBusy = joins.isWorking || starts.isWorking;
  const typing = { mic: false, autoComplete: 'off', editable: !isBusy } as const;
  return (
    <>
      <Panel main label="Sync your devices">
        <AppText>
          Write on one device and go on with another. Everything is locked before it leaves, and only your own
          devices have the key.
        </AppText>
        <AppText variant="small">You don&apos;t need it. The app does everything without it too.</AppText>
      </Panel>
      <Panel label="I have a code">
        <AppText>It is on the device that syncs already, in Options, Sync.</AppText>
        <Field
          {...typing}
          label="Sync code"
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
        />
        <ActionMessage message={joins.message} />
        <Button
          label={joins.isWorking ? 'Getting your journal…' : 'Use this code'}
          disabled={isBusy}
          why={!code.trim() && 'Type the code first.'}
          onPress={() =>
            void joins.run(async () => {
              // Says what is wrong with it before anything is asked.
              readCode(code);
              if (await journal.sync.hasOwnGames()) onChoose({ code });
              else await joinSync(journal, code, 'replace');
              return null;
            })
          }
        />
      </Panel>
      <Panel label="This is my first device">
        <AppText>Sync is being tried out, so starting it takes an invite word.</AppText>
        <Field
          {...typing}
          label="Invite word"
          value={invite}
          onChangeText={setInvite}
          autoCapitalize="none"
        />
        <ActionMessage message={starts.message} />
        <Button
          label={starts.isWorking ? 'Starting…' : 'Start syncing'}
          kind="quiet"
          disabled={isBusy}
          why={!invite.trim() && 'Type the invite first.'}
          onPress={() =>
            void starts.run(async () => {
              await startSync(journal, invite);
              return null;
            })
          }
        />
      </Panel>
    </>
  );
}
