import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';

import { ValidationError } from '@/domain/errors';
import {
  isBlankSession,
  parsePlayTime,
  type Session,
  type SessionDetails,
  type SessionText,
} from '@/domain/session';
import { space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Chip, Chips } from './chip';
import { Field } from './field';
import { Panel } from './panel';
import { Screen } from './screen';

/** Everything on the page as typed. The id is made once, so a session can't be saved twice. */
export type SessionDraft = Omit<SessionDetails, 'minutes'> & {
  id: string;
  hours: string;
  minutes: string;
};

export function toDraft(session: Session): SessionDraft {
  const { id, minutes, ...details } = session;
  return {
    ...details,
    id,
    hours: minutes && minutes >= 60 ? String(Math.floor(minutes / 60)) : '',
    minutes: minutes && minutes % 60 ? String(minutes % 60) : '',
  };
}

type Props = {
  gameTitle: string;
  draft: SessionDraft;
  isNew: boolean;
  onDraft: (draft: SessionDraft) => void;
  onCancel: () => void;
  onSave: (id: string, details: SessionDetails) => Promise<void>;
  onDelete?: () => Promise<void>;
};

const daysBack = ['Today', 'Yesterday', '2 days ago', '3 days ago'];

function dayBefore(count: number): Date {
  const day = new Date();
  day.setDate(day.getDate() - count);
  return day;
}

export function SessionForm({ gameTitle, isNew, onDraft, onCancel, onSave, onDelete, ...props }: Props) {
  const styles = useStyles(makeStyles);
  const [draft, setDraft] = useState(props.draft);
  const [showMore, setShowMore] = useState(!isNew);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // State updates too late to stop a fast double tap, so a ref guards the save.
  const busy = useRef(false);

  function change(part: Partial<SessionDraft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    setProblem(null);
    onDraft(next);
  }

  async function run(action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setProblem(null);
    try {
      await action();
    } catch (error) {
      setProblem(
        error instanceof ValidationError
          ? error.message
          : "That didn't save. What you typed is still here, so you can try again.",
      );
      busy.current = false;
      setSaving(false);
    }
  }

  const save = () =>
    run(async () => {
      const { id, hours, minutes, ...details } = draft;
      await onSave(id, { ...details, minutes: parsePlayTime(hours, minutes) });
    });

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
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={styles.top}>
          <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={12}>
            <AppText tone="link">Cancel</AppText>
          </Pressable>
          <AppText variant="small" numberOfLines={1} style={styles.game}>
            {gameTitle}
          </AppText>
        </View>
        <Panel main label="Where I left off">
          {text('place', 'Where are you?', 'Stopped near the falls')}
          {text('nextStep', "What's next?", 'Find a way behind the water', 2)}
          {text('doing', 'What were you doing?', 'Looking for the ferryman', 2)}
          {problem && (
            <AppText variant="small" tone="danger" accessibilityLiveRegion="polite">
              {problem}
            </AppText>
          )}
          <Button
            label={saving ? 'Saving' : 'Save'}
            disabled={saving || isBlankSession(draft)}
            onPress={save}
          />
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
            <View style={styles.time}>
              <View style={styles.half}>
                <Field
                  label="Hours"
                  keyboardType="number-pad"
                  maxLength={2}
                  value={draft.hours}
                  onChangeText={(hours) => change({ hours })}
                />
              </View>
              <View style={styles.half}>
                <Field
                  label="Minutes"
                  keyboardType="number-pad"
                  maxLength={3}
                  value={draft.minutes}
                  onChangeText={(minutes) => change({ minutes })}
                />
              </View>
            </View>
          </Panel>
        ) : (
          <Button label="Add more" kind="quiet" onPress={() => setShowMore(true)} />
        )}
        {onDelete && <Button label="Delete" kind="quiet" disabled={saving} onPress={() => run(onDelete)} />}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.background },
    top: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
    game: { flex: 1, textAlign: 'right' },
    group: { gap: space.xs },
    time: { flexDirection: 'row', gap: space.md },
    half: { flex: 1 },
  });
