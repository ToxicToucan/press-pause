/** The form for an achievement. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { DayField } from '@/components/writing/day-field';
import { EmojiField } from '@/components/writing/emoji-field';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { HiddenGate, HideButton } from '@/components/journal/spoilers';
import { GoneNotice } from '@/components/ui/missing-game';
import { Panel } from '@/components/page/panel';
import { PickField } from '@/components/writing/pick-field';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { useCancel } from '@/components/page/use-cancel';
import {
  blankAchievement,
  longestTitle,
  type Achievement,
  type AchievementDetails,
} from '@/domain/journal/achievement';
import { readDay } from '@/domain/basics/day-words';
import type { Entry } from '@/domain/journal/entry';
import { titleOf } from '@/domain/writing/markdown';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useAchievements, useEntries, useGame, useRevealed } from '@/state/records';

const suggestions = Array.from('🏆⭐👑💎🔥⚔🛡💀🎯🗝🗺👻');

/** The day is only words until it is saved. */
type Draft = Omit<AchievementDetails, 'earnedOn'> & { earnedOn: string };

/** Makes an achievement for one game, or changes one. */
export default function AchievementFormScreen() {
  const { id, achievement: which } = useLocalSearchParams<{ id: string; achievement?: string }>();
  const { achievements: journal } = useJournal();
  const offerUndo = useUndo();
  const game = useGame(id);
  const achievements = useAchievements(id);
  const entries = useEntries(id);
  const saved = achievements?.find((item) => item.id === which);
  const revealed = useRevealed('achievement', saved);
  const { record: achievement } = revealed;
  const draft = useDraft<Draft>(['achievement', id, which].filter(Boolean).join('/'));
  const openList = () => router.dismissTo({ pathname: '/game/[id]', params: { id, tab: 'achievement' } });
  const close = () => leavePage(openList);
  const cancel = useCancel(draft, close);
  if (!game || !achievements || !entries || draft.saved === undefined) return <Screen />;

  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return (
      <HiddenGate title={game.title} kind="achievement" record={saved} revealed={revealed} onCancel={close} />
    );
  }
  if (saved && !achievement) return <Screen />;
  if (which && !saved) {
    return (
      <FormScreen title={game.title} onCancel={close}>
        <GoneNotice text="This achievement is no longer here." />
      </FormScreen>
    );
  }
  // The parts of the achievement that the form can change. The draft is what was typed last time, if any.
  const { title, icon, notes, earnedOn, entryId } = achievement ?? blankAchievement;
  return (
    <AchievementForm
      heading={game.title}
      saved={achievement ?? null}
      start={{ title, icon, notes, entryId, earnedOn: earnedOn ?? '', ...draft.saved }}
      entries={entries}
      onDraft={draft.keep}
      onCancel={cancel}
      onSave={async (written) => {
        const input = { ...written, earnedOn: readDay(written.earnedOn) };
        if (achievement) await journal.edit(achievement.id, input);
        else await journal.add(id, input);
        await draft.clear();
        // The first one brings its tab along, so show where it went.
        if (achievement) close();
        else openList();
      }}
      onRemove={async (old) => {
        await journal.remove(old.id);
        await draft.clear();
        offerUndo(`Deleted “${old.title}”`, () => journal.restore(old.id));
        close();
      }}
    />
  );
}

type Props = {
  heading: string;
  /** Null for a new one. */
  saved: Achievement | null;
  start: Draft;
  entries: Entry[];
  onDraft: (draft: Draft) => void;
  onCancel: () => void;
  onSave: (draft: Draft) => Promise<void>;
  onRemove: (old: Achievement) => Promise<void>;
};

/** The form itself. It only knows what it is given, and hands what was written back through `onSave`. */
function AchievementForm({ heading, saved, start, entries, onDraft, onCancel, onSave, onRemove }: Props) {
  const [draft, setDraft] = useState(start);
  const [showMore, setShowMore] = useState(
    Boolean(saved ?? start.notes ?? start.entryId) || start.earnedOn !== '',
  );
  const { saving, problem, run, clearProblem } = useSave();
  function change(part: Partial<Draft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }
  // To-dos it can belong to: those that are open, and the one that was picked already.
  const todos = entries.filter(
    ({ id, kind, doneAt, parentId }) =>
      kind === 'todo' && !parentId && (!doneAt || id === start.entryId || id === draft.entryId),
  );

  return (
    <FormScreen
      title={heading}
      onCancel={onCancel}
      save={{
        problem,
        disabled: saving,
        why: !draft.title.trim() && 'Give it a name first.',
        onPress: () => run(() => onSave(draft)),
      }}>
      <Panel main label={saved ? 'Achievement' : 'New achievement'}>
        <Field
          label="What do you want to pull off?"
          placeholder="Beat a boss without healing"
          autoCorrect
          autoCapitalize="sentences"
          maxLength={longestTitle}
          value={draft.title}
          onChangeText={(title) => change({ title })}
        />
        <EmojiField
          label="Icon"
          value={draft.icon}
          suggestions={suggestions}
          onChange={(icon) => change({ icon })}
        />
        <Problem text={problem} />
        <Button
          label="Save"
          disabled={saving}
          why={!draft.title.trim() && 'Give it a name first.'}
          onPress={() => run(() => onSave(draft))}
        />
      </Panel>

      {showMore ? (
        <Panel label="Details">
          <Field
            label="Notes"
            autoCorrect
            autoCapitalize="sentences"
            lines={3}
            value={draft.notes ?? ''}
            onChangeText={(notes) => change({ notes })}
          />
          <PickField
            label="Goes with this to-do"
            add="+ To-do or counter"
            options={todos.map(({ id, text }) => ({ id, name: titleOf(text) }))}
            picked={draft.entryId ? [draft.entryId] : []}
            onChange={(picked) => change({ entryId: picked.at(-1) ?? null })}
          />
          {draft.entryId && (
            <AppText variant="small">Shows how far along it is. You still decide when it is earned.</AppText>
          )}
          <DayField
            label="Earned on"
            none="Not earned yet"
            value={draft.earnedOn}
            onChange={(earnedOn) => change({ earnedOn })}
          />
        </Panel>
      ) : (
        <Button label="Add notes, a to-do or a day" kind="quiet" onPress={() => setShowMore(true)} />
      )}
      {saved && (
        <>
          <HideButton kind="achievement" record={saved} />
          <Button label="Delete" kind="quiet" disabled={saving} onPress={() => run(() => onRemove(saved))} />
        </>
      )}
    </FormScreen>
  );
}
