/** The form at the end of a session. */

import { Fragment, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  describePlayTime,
  isBlankSession,
  nothingNew,
  parsePlayTime,
  type Session,
  type SessionDetails,
  type SessionText,
  toTimeFields,
} from '@/domain/sessions/session';
import { says, toggleLine, type Happened } from '@/domain/sessions/this-session';
import { extraQuestions, type ExtraQuestion } from '@/domain/sessions/session-questions';
import { useToday } from '@/state/today';
import { space } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { Field } from '@/components/writing/field';
import { HideButton } from '@/components/journal/spoilers';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Hangout, PlayerPicture } from '@/components/player/player-picture';
import { PlaceField } from '@/components/journal/place-field';

import { GoingField } from './going-field';

/** Everything on the page as typed. The id is made once, so a session can't be saved twice. */
export type SessionDraft = Omit<SessionDetails, 'minutes'> & {
  id: string;
  hours: string;
  minutes: string;
  /** The timer filled in the time, and it still holds. */
  fromTimer?: boolean;
};

/** A saved session as the form needs it. */
export function toDraft(session: Session): SessionDraft {
  const { id, minutes, goalIds: _, ...details } = session;
  return {
    ...details,
    id,
    ...toTimeFields(minutes),
  };
}

type Props = {
  gameId: string;
  gameTitle: string;
  draft: SessionDraft;
  /** Left out when writing a new one. */
  session?: Session | null;
  onDraft: (draft: SessionDraft) => void;
  onCancel: () => void;
  onSave: (id: string, details: SessionDetails) => Promise<void>;
  /** Set after End session. Ends one too short to keep. */
  onSkip?: () => Promise<void>;
  /** Sessions have no timer, so a session without notes still leaves a line. */
  isUntimed?: boolean;
  /** Set after End session. The timer goes on. */
  onKeepPlaying?: () => Promise<void>;
  /** The extra ones to ask right away. */
  questions: ExtraQuestion[];
  /** Where they are going already. A new session that says nothing keeps it. */
  now?: string;
  /** What the player set out to do, to tick off. */
  goals?: ReactNode;
  /** What was finished and written meanwhile, to put in the note with a tap. */
  happened?: Happened[];
  onDelete?: () => Promise<void>;
};

const daysBack = ['Today', 'Yesterday', '2 days ago', '3 days ago'];

function dayBefore(count: number, now = new Date()): Date {
  const day = new Date(now);
  day.setDate(day.getDate() - count);
  return day;
}

/** What the player did and where they go next, at the end of a session or later on. */
export function SessionForm({
  gameId,
  gameTitle,
  session,
  onDraft,
  onCancel,
  onSave,
  onSkip,
  isUntimed,
  onKeepPlaying,
  goals,
  happened = [],
  now,
  onDelete,
  ...props
}: Props) {
  const today = useToday();
  const [draft, setDraft] = useState(props.draft);
  // What was typed before the app closed is never behind a button.
  const [isWriting, setIsWriting] = useState(!isBlankSession(props.draft));
  const [asked, setAsked] = useState(
    extraQuestions.filter(
      (question) => props.questions.includes(question) || (question !== 'time' && props.draft[question]),
    ),
  );
  const { saving, problem, run, clearProblem } = useSave();

  function change(part: Partial<SessionDraft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    clearProblem();
    onDraft(next);
  }

  const save = (written?: Partial<SessionDetails>) =>
    run(async () => {
      const { id, hours, minutes, fromTimer: _, ...details } = draft;
      await onSave(id, { ...details, ...written, minutes: parsePlayTime(hours, minutes) });
    });

  const hasTime = Number(draft.hours) > 0 || Number(draft.minutes) > 0;
  // Only the time is enough to save, when the session was there already.
  const isTimeOnly = isBlankSession(draft) && hasTime && Boolean(session);

  // Makes one of the text fields. They only differ in their words.
  const text = (name: SessionText, label: string, placeholder: string, lines?: number) => (
    <Field
      label={label}
      placeholder={placeholder}
      autoCorrect
      autoCapitalize="sentences"
      lines={lines}
      fills
      value={draft[name] ?? ''}
      onChangeText={(value) => change({ [name]: value })}
    />
  );

  const played = Number(draft.hours) * 60 + Number(draft.minutes);
  const noNotes =
    hasTime || isUntimed ? () => save({ notes: nothingNew }) : () => run(async () => onSkip?.());

  if (onSkip && !isWriting) {
    return (
      <FormScreen title={gameTitle} onCancel={onCancel}>
        <Panel main label="Done for now?">
          {hasTime && <AppText>{`You played ${describePlayTime(played)}.`}</AppText>}
          {/* The same size and look, because neither is the better answer. */}
          <Button
            label="No notes"
            accessibilityHint={hasTime || isUntimed ? `Saves "${nothingNew}"` : undefined}
            kind="outline"
            disabled={saving}
            onPress={noNotes}
          />
          <Button label="Session notes" kind="outline" disabled={saving} onPress={() => setIsWriting(true)} />
          <Problem text={problem} />
        </Panel>
        {goals}
        {onKeepPlaying && (
          <Button label="Keep playing" kind="quiet" disabled={saving} onPress={() => run(onKeepPlaying)} />
        )}
        <Hangout>
          <PlayerPicture pose="wave" />
        </Hangout>
      </FormScreen>
    );
  }

  // The questions that aren't asked at first. Each has the name of its button, and the field that opens in
  // its place.
  const extras: Record<ExtraQuestion, { add: string; field: ReactNode }> = {
    place: {
      add: 'Place',
      field: (
        <PlaceField
          gameId={gameId}
          label="Where are you?"
          placeholder="Stopped near the falls"
          place={draft.place}
          placeId={null}
          onChange={({ place }) => change({ place })}
        />
      ),
    },
    doing: {
      add: 'Doing',
      field: text('doing', 'What were you doing?', 'Looking for the ferryman', 2),
    },
    accomplished: {
      add: 'Got done',
      field: text('accomplished', 'What did you get done?', 'Beat the second boss', 2),
    },
    saveSlot: {
      add: 'Which save',
      field: text('saveSlot', 'Which save?', 'Slot 2, by the well'),
    },
    time: {
      add: 'Day and time',
      field: (
        <>
          <View style={styles.group}>
            <AppText variant="small">Played</AppText>
            <Chips accessibilityRole="radiogroup">
              {daysBack.map((label, count) => (
                <Chip
                  key={label}
                  role="radio"
                  label={label}
                  selected={
                    dayBefore(count, today).toDateString() === new Date(draft.playedAt).toDateString()
                  }
                  onPress={() => change({ playedAt: dayBefore(count).toISOString() })}
                />
              ))}
            </Chips>
          </View>
          {draft.fromTimer && (
            <AppText variant="small">The timer filled this in. Change it if it’s off.</AppText>
          )}
          <View style={styles.time}>
            <View style={styles.half}>
              <Field
                label="Hours"
                keyboardType="number-pad"
                maxLength={2}
                value={draft.hours}
                onChangeText={(hours) => change({ hours, fromTimer: false })}
              />
            </View>
            <View style={styles.half}>
              <Field
                label="Minutes"
                keyboardType="number-pad"
                maxLength={3}
                value={draft.minutes}
                onChangeText={(minutes) => change({ minutes, fromTimer: false })}
              />
            </View>
          </View>
        </>
      ),
    },
  };
  const rest = extraQuestions.filter((question) => !asked.includes(question));
  const saveIt = {
    problem,
    disabled: saving,
    why: isBlankSession(draft) && !isTimeOnly && !onSkip && 'Write or pick something first.',
    // Nothing here has to be filled in.
    onPress: onSkip && isBlankSession(draft) ? noNotes : () => void save(),
  };

  return (
    <FormScreen title={gameTitle} onCancel={onCancel} save={saveIt}>
      {goals}
      <Panel label="What did you do?" note={hasTime ? describePlayTime(played) : undefined}>
        {text('notes', 'In this session', 'Found a door behind the falls', 3)}
        {happened.length > 0 && (
          <View style={styles.group}>
            <AppText variant="small">Tap what belongs in it</AppText>
            <Chips>
              {happened.map(({ id, text: line }) => (
                <Chip
                  key={id}
                  role="checkbox"
                  label={line}
                  selected={says(draft.notes, line)}
                  onPress={() => change({ notes: toggleLine(draft.notes, line) })}
                />
              ))}
            </Chips>
          </View>
        )}
        {asked.map((question) => (
          <Fragment key={question}>{extras[question].field}</Fragment>
        ))}
      </Panel>
      <Panel main label="Where are you going next?">
        <GoingField
          gameId={gameId}
          going={{ text: draft.nextStep, todoId: draft.nextTodoId ?? null }}
          now={now}
          onChange={({ text: nextStep, todoId: nextTodoId }) => change({ nextStep, nextTodoId })}
        />
      </Panel>
      <Problem text={problem} />
      <Button
        label={saving ? 'Saving' : 'Save'}
        disabled={saveIt.disabled}
        why={saveIt.why}
        onPress={saveIt.onPress}
      />

      {rest.length > 0 && (
        <View style={styles.group}>
          <AppText variant="small" tone="onBackgroundMuted">
            Add more, if you like
          </AppText>
          <View style={styles.more}>
            {rest.map((question) => (
              <Button
                key={question}
                label={`+ ${extras[question].add}`}
                accessibilityLabel={`Add ${extras[question].add.toLowerCase()}`}
                kind="quiet"
                small
                onPress={() =>
                  setAsked(extraQuestions.filter((one) => one === question || asked.includes(one)))
                }
              />
            ))}
          </View>
        </View>
      )}
      {session && <HideButton kind="session" record={session} />}
      {onDelete && <Button label="Delete" kind="quiet" disabled={saving} onPress={() => run(onDelete)} />}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.xs },
  time: { flexDirection: 'row', gap: space.md },
  half: { flex: 1 },
  more: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
