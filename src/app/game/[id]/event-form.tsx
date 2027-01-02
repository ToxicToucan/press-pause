/** The form for an event on a timeline. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Dropdown } from '@/components/ui/dropdown';
import { GoneNotice } from '@/components/ui/missing-game';
import { useUndo } from '@/components/ui/undo';
import { HiddenGate, HideButton } from '@/components/journal/spoilers';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useCancel } from '@/components/page/use-cancel';
import { DayField } from '@/components/writing/day-field';
import { EmojiField } from '@/components/writing/emoji-field';
import { Field } from '@/components/writing/field';
import { today } from '@/domain/basics/dates';
import { readDay } from '@/domain/basics/day-words';
import { ValidationError } from '@/domain/basics/errors';
import {
  blankEvent,
  longestDate,
  longestTitle,
  placeInStory,
  storyOf,
  type EventDetails,
  type GameEvent,
} from '@/domain/journal/event';
import { useDraft } from '@/state/drafts';
import { useJournal } from '@/state/journal-context';
import { useEvents, useGame, useRevealed } from '@/state/records';

const suggestions = Array.from('📜⚔👑🏰🌊🔥💀🌙⚡🚪❤🎮');

/** Goes before everything else in the story. */
const veryStart = 'start';

/** The day is only words until it is saved. */
type Draft = Omit<EventDetails, 'day' | 'storyDate'> & {
  isStory: boolean;
  day: string;
  storyDate: string;
  /** The event it comes after, or the very start. Null until the player picks, so the date decides. */
  after: string | null;
};

/** Writes down an event for one of the two timelines of a game, or changes one. */
export default function EventFormScreen() {
  const { id, event: which, story } = useLocalSearchParams<{ id: string; event?: string; story?: 'yes' }>();
  const { events: journal } = useJournal();
  const offerUndo = useUndo();
  const game = useGame(id);
  const events = useEvents(id);
  const saved = events?.find((item) => item.id === which);
  const revealed = useRevealed('event', saved);
  const { record: event } = revealed;
  const draft = useDraft<Draft>(['event', id, which ?? (story ? 'story' : 'day')].join('/'));
  const openTimeline = (view?: 'story') =>
    router.dismissTo({ pathname: '/game/[id]/timeline', params: { id, view } });
  const close = () => leavePage(() => openTimeline(story && 'story'));
  const cancel = useCancel(draft, close);
  if (!game || !events || draft.saved === undefined) return <Screen />;

  if (saved && saved.hidden.length > 0 && !revealed.isOpen) {
    return <HiddenGate title={game.title} kind="event" record={saved} revealed={revealed} onCancel={close} />;
  }
  if (saved && !event) return <Screen />;
  if (which && !saved) {
    return (
      <FormScreen title={game.title} onCancel={close}>
        <GoneNotice text="This event is no longer here." />
      </FormScreen>
    );
  }
  const { title, icon, notes, day, storyDate } = event ?? blankEvent;
  return (
    <EventForm
      heading={game.title}
      saved={event ?? null}
      start={{
        ...{ title, icon, notes, after: null },
        isStory: event ? day === null : story === 'yes',
        day: day ?? today(),
        storyDate: storyDate ?? '',
        ...draft.saved,
      }}
      story={storyOf(events)}
      onDraft={draft.keep}
      onCancel={cancel}
      onSave={async ({ isStory, after: _, ...written }, at) => {
        const input = {
          ...written,
          day: isStory ? null : readDay(written.day, { coarse: true }),
          storyDate: isStory ? written.storyDate : null,
        };
        if (!isStory && !input.day) throw new ValidationError('Write the day it happened.');
        if (event) await journal.edit(event.id, input, at);
        else await journal.add(id, input, at);
        await draft.clear();
        // It can be on the other timeline now, so show where it went.
        if (event) close();
        else openTimeline(isStory ? 'story' : undefined);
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
  saved: GameEvent | null;
  start: Draft;
  story: GameEvent[];
  onDraft: (draft: Draft) => void;
  onCancel: () => void;
  /** `at` is its place in the story. */
  onSave: (draft: Draft, at?: number) => Promise<void>;
  onRemove: (old: GameEvent) => Promise<void>;
};

/** The form itself. An event has a real day, or a place in the story. */
function EventForm({ heading, saved, start, story, onDraft, onCancel, onSave, onRemove }: Props) {
  const [draft, setDraft] = useState(start);
  const { saving, problem, run, clearProblem } = useSave();
  function change(part: Partial<Draft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }
  // Where in the story it goes. What was picked by hand wins. Next comes where it stands already, then what
  // its date says, and at last the end.
  const others = story.filter(({ id }) => id !== saved?.id);
  /** Where it is now, for one that was in the story already and keeps its date. */
  const now = saved ? story.findIndex(({ id }) => id === saved.id) : -1;
  const stays = now >= 0 && draft.storyDate.trim() === (saved?.storyDate ?? '');
  const picked = draft.after === veryStart ? 0 : others.findIndex(({ id }) => id === draft.after) + 1;
  const isPicked = draft.after === veryStart || picked > 0;
  const at = isPicked
    ? picked
    : stays
      ? now
      : (placeInStory(draft.storyDate, others) ?? (now >= 0 ? now : others.length));
  const save = {
    disabled: saving,
    why: !draft.title.trim() && 'Say what happened first.',
    onPress: () => run(() => onSave(draft, draft.isStory ? at : undefined)),
  };

  return (
    <FormScreen title={heading} onCancel={onCancel} save={{ problem, ...save }}>
      <Panel main label={saved ? 'Event' : 'New event'}>
        <Field
          label="What happened?"
          placeholder={draft.isStory ? 'The great flood' : 'Moved to a new TV'}
          autoCorrect
          autoCapitalize="sentences"
          maxLength={longestTitle}
          value={draft.title}
          onChangeText={(title) => change({ title })}
        />
        <Chips accessibilityRole="radiogroup">
          <Chip
            role="radio"
            label="On a real day"
            selected={!draft.isStory}
            onPress={() => change({ isStory: false })}
          />
          <Chip
            role="radio"
            label="In the story"
            selected={draft.isStory}
            onPress={() => change({ isStory: true })}
          />
        </Chips>
        {draft.isStory ? (
          <>
            <Field
              label="When, in the game"
              placeholder="Year 988, Day 14 or Act 2"
              note="Any words the game uses. Empty is fine too."
              autoCorrect={false}
              autoCapitalize="sentences"
              maxLength={longestDate}
              value={draft.storyDate}
              onChangeText={(storyDate) => change({ storyDate })}
            />
            {others.length > 0 && (
              <Dropdown
                label="After"
                options={[
                  { id: veryStart, label: 'Nothing, it’s the first' },
                  ...others.map(({ id, title, storyDate }) => ({
                    id,
                    label: storyDate ? `${storyDate}: ${title}` : title,
                  })),
                ]}
                value={at === 0 ? veryStart : (others[at - 1]?.id ?? veryStart)}
                onChange={(after) => change({ after })}
              />
            )}
          </>
        ) : (
          <DayField label="Day" coarse value={draft.day} onChange={(day) => change({ day })} />
        )}
        <Problem text={problem} />
        <Button label="Save" {...save} />
      </Panel>

      <Panel label="Details">
        <Field
          label="Notes"
          autoCorrect
          autoCapitalize="sentences"
          lines={3}
          value={draft.notes ?? ''}
          onChangeText={(notes) => change({ notes })}
        />
        <EmojiField
          label="Icon"
          value={draft.icon}
          suggestions={suggestions}
          onChange={(icon) => change({ icon })}
        />
      </Panel>
      {saved && (
        <>
          <HideButton kind="event" record={saved} />
          <Button label="Delete" kind="quiet" disabled={saving} onPress={() => run(() => onRemove(saved))} />
        </>
      )}
      {!saved && draft.isStory && others.length > 1 && (
        <AppText variant="small">You can also hold an event on the timeline and drag it.</AppText>
      )}
    </FormScreen>
  );
}
