import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip, Chips } from '@/components/chip';
import { EmojiField } from '@/components/emoji-field';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { HiddenGate, HideButton } from '@/components/hidden';
import { Gone } from '@/components/missing-game';
import { Panel } from '@/components/panel';
import { PickField } from '@/components/pick-field';
import { Screen } from '@/components/screen';
import { useUndo } from '@/components/undo';
import { backTo } from '@/components/world-links';
import {
  blankAchievement,
  longestTitle,
  type Achievement,
  type AchievementDetails,
} from '@/domain/achievement';
import { today } from '@/domain/dates';
import type { Entry } from '@/domain/entry';
import { parseDay } from '@/domain/game';
import { titleOf } from '@/domain/markdown';
import { useDraft } from '@/state/drafts';
import { useAchievements, useEntries, useGame, useJournal, useRevealed } from '@/state/journal-provider';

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
  const close = () => backTo(openList);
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
        <Gone text="This achievement is no longer here." />
      </FormScreen>
    );
  }
  const { title, icon, notes, earnedOn, entryId } = achievement ?? blankAchievement;
  return (
    <AchievementForm
      heading={game.title}
      saved={achievement ?? null}
      start={{ title, icon, notes, entryId, earnedOn: earnedOn ?? '', ...draft.saved }}
      entries={entries}
      onDraft={draft.keep}
      onCancel={() => {
        void draft.clear();
        close();
      }}
      onSave={async (written) => {
        const input = { ...written, earnedOn: parseDay(written.earnedOn) };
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
  const todos = entries.filter(
    ({ id, kind, doneAt, parentId }) =>
      kind === 'todo' && !parentId && (!doneAt || id === start.entryId || id === draft.entryId),
  );

  return (
    <FormScreen
      title={heading}
      onCancel={onCancel}
      save={{ problem, disabled: saving || !draft.title.trim(), onPress: () => run(() => onSave(draft)) }}>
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
          disabled={saving || !draft.title.trim()}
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
          <Field
            label="Earned on"
            placeholder={today()}
            keyboardType="numbers-and-punctuation"
            value={draft.earnedOn}
            onChangeText={(earnedOn) => change({ earnedOn })}
          />
          <Chips>
            <Chip
              role="checkbox"
              label={draft.earnedOn ? 'Not earned yet' : 'Earned today'}
              selected={false}
              onPress={() => change({ earnedOn: draft.earnedOn ? '' : today() })}
            />
          </Chips>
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
