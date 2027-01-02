/** Makes notes and to-dos of a guide's page. Nothing is saved before the player picked it. */

import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { BackLink } from '@/components/tabs/back-link';
import { GuideParts, type GuideNotesDraft } from '@/components/guides/notes-from-guide';
import { notesDraft } from '@/components/guides/guide-routes';
import { openTab } from '@/components/journal/game-routes';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useCancel } from '@/components/page/use-cancel';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { useUndo } from '@/components/ui/undo';
import { describeMade, makeOf, partsOf } from '@/domain/journal/guide-parts';
import { asMarkdown, nameOfLink, type Link } from '@/domain/journal/link';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useGame, useLinks } from '@/state/records';

/** Makes notes from a guide. What was read from the website waits in a draft, and this page finds it. */
export default function GuideNotesScreen() {
  const { id, link: linkId } = useLocalSearchParams<{ id: string; link: string }>();
  const game = useGame(id);
  const link = useLinks(id)?.find((one) => one.id === linkId);
  const draft = useDraft<GuideNotesDraft>(notesDraft(id, linkId));
  if (!game || draft.saved === undefined) return <Screen />;
  if (!draft.saved || !link) {
    return (
      <Screen>
        <BackLink onPress={() => leavePage(() => openTab(id, 'journal'))} />
        <AppText variant="screenTitle">Nothing read yet</AppText>
        <AppText>Open a website in Guides, tap the three dots and pick Make notes and to-dos.</AppText>
      </Screen>
    );
  }
  return <GuideNotesForm {...{ id, link, draft }} title={game.title} start={draft.saved} />;
}

type FormProps = {
  id: string;
  link: Link;
  title: string;
  start: GuideNotesDraft;
  draft: ReturnType<typeof useDraft<GuideNotesDraft>>;
};

/** The parts of the guide, each with what it becomes: a note, a to-do or nothing. */
function GuideNotesForm({ id, link, title, start, draft }: FormProps) {
  const { guideNotes } = useJournal();
  const offerUndo = useUndo();
  const [read, setRead] = useState(start);
  const { saving, problem, run } = useSave();
  const isHidden = link.hidden.length > 0;
  const name = isHidden ? 'Hidden guide' : nameOfLink(link);
  const parts = useMemo(() => partsOf(read.lines, name), [read.lines, name]);
  // The name of a hidden guide would show in a note that isn't.
  const from = isHidden
    ? ''
    : `From ${asMarkdown({ label: null, url: read.address, start: null }, name.replace(/[[\]\n]/g, ' '))}`;
  // What would be saved with the choices of now. The button counts it, so there are no surprises.
  const made = makeOf(parts, read.choices, from);
  const label = describeMade(made);
  const hasTodos = made.some(({ kind }) => kind === 'todo');
  const leave = () => leavePage(() => openTab(id, 'journal'));
  const cancel = useCancel(draft, leave);
  function keep(next: GuideNotesDraft) {
    setRead(next);
    void draft.keep(next);
  }
  const save = () =>
    run(async () => {
      const added = await draft.save((key) =>
        guideNotes.save(id, { made, areGoals: hasTodos && read.areGoals, draft: key }),
      );
      offerUndo(`Added ${label}`, () => guideNotes.undo(added), {
        open: () => router.push({ pathname: '/game/[id]', params: { id } }),
      });
      leave();
    });
  return (
    <FormScreen
      title={title}
      onCancel={cancel}
      save={{ problem, disabled: saving, why: !label && 'Pick a part first.', onPress: () => void save() }}>
      <Panel main label={name} note={`${parts.length}`}>
        <AppText>
          Tap a part and pick what it becomes. Only what you pick is saved, and the page isn’t sent anywhere.
        </AppText>
        <GuideParts
          parts={parts}
          choices={read.choices}
          onChoose={(part, choice) => keep({ ...read, choices: { ...read.choices, [part]: choice } })}
        />
      </Panel>
      {hasTodos && (
        <CheckRow
          label="Make the to-dos goals"
          about="They show up when you start a session"
          checked={read.areGoals}
          onPress={() => keep({ ...read, areGoals: !read.areGoals })}
        />
      )}
      <Problem text={problem} />
      <Button
        label={label ? `Add ${label}` : 'Nothing picked yet'}
        disabled={saving}
        why={!label && 'Tap a part above, and pick what it becomes.'}
        onPress={() => void save()}
      />
    </FormScreen>
  );
}
