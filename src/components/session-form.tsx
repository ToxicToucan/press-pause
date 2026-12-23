import { useState, type ReactNode } from 'react';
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
} from '@/domain/session';
import { space } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Chip, Chips } from './chip';
import { Field } from './field';
import { HideButton } from './hidden';
import { FormScreen, Problem, useSave } from './form-screen';
import { Panel } from './panel';
import { PlaceField } from './place-field';

/** Everything on the page as typed. The id is made once, so a session can't be saved twice. */
export type SessionDraft = Omit<SessionDetails, 'minutes'> & {
  id: string;
  hours: string;
  minutes: string;
  /** The timer filled in the time, and it still holds. */
  fromTimer?: boolean;
};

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
  /** What the player set out to do, to tick off. */
  goals?: ReactNode;
  onDelete?: () => Promise<void>;
};

const daysBack = ['Today', 'Yesterday', '2 days ago', '3 days ago'];

function dayBefore(count: number): Date {
  const day = new Date();
  day.setDate(day.getDate() - count);
  return day;
}

export function SessionForm({
  gameId,
  gameTitle,
  session,
  onDraft,
  onCancel,
  onSave,
  onSkip,
  goals,
  onDelete,
  ...props
}: Props) {
  const [draft, setDraft] = useState(props.draft);
  const [showMore, setShowMore] = useState(Boolean(session) || Boolean(props.draft.fromTimer));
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
  const isTimeOnly = isBlankSession(draft) && hasTime && Boolean(session);

  const text = (name: SessionText, label: string, placeholder: string, lines?: number) => (
    <Field
      label={label}
      placeholder={placeholder}
      autoCorrect
      autoCapitalize="sentences"
      lines={lines}
      value={draft[name] ?? ''}
      onChangeText={(value) => change({ [name]: value })}
    />
  );

  return (
    <FormScreen title={gameTitle} onCancel={onCancel}>
      {goals}
      <Panel main label={onSkip ? 'Session ended' : 'Where I left off'}>
        {onSkip && (
          <AppText>
            {hasTime
              ? `You played ${describePlayTime(Number(draft.hours) * 60 + Number(draft.minutes))}. Leave yourself a note?`
              : 'Leave yourself a note?'}
          </AppText>
        )}
        <PlaceField
          gameId={gameId}
          label="Where are you?"
          placeholder="Stopped near the falls"
          place={draft.place}
          placeId={null}
          onChange={({ place }) => change({ place })}
        />
        {text('nextStep', "What's next?", 'Find a way behind the water', 2)}
        {text('doing', 'What were you doing?', 'Looking for the ferryman', 2)}
        <Problem text={problem} />
        <Button
          label={saving ? 'Saving' : 'Save'}
          disabled={saving || (isBlankSession(draft) && !isTimeOnly)}
          onPress={() => save()}
        />
        {onSkip && isBlankSession(draft) && (
          <Button
            label="No notes"
            accessibilityHint={hasTime ? `Saves "${nothingNew}"` : undefined}
            kind="quiet"
            disabled={saving}
            onPress={hasTime ? () => save({ notes: nothingNew }) : () => run(onSkip)}
          />
        )}
        <AppText variant="small">Fill in as much or as little as you like.</AppText>
      </Panel>

      {showMore ? (
        <Panel label="More about this session">
          {text('accomplished', 'What did you get done?', 'Beat the second boss', 2)}
          {text('notes', 'Anything else', 'Whatever you want to remember', 4)}
          <View style={styles.group}>
            <AppText variant="small">Played</AppText>
            <Chips accessibilityRole="radiogroup">
              {daysBack.map((label, count) => (
                <Chip
                  key={label}
                  role="radio"
                  label={label}
                  selected={dayBefore(count).toDateString() === new Date(draft.playedAt).toDateString()}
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
        </Panel>
      ) : (
        <Button label="Add more" kind="quiet" onPress={() => setShowMore(true)} />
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
});
