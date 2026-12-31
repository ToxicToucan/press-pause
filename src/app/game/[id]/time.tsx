/** Corrects the play time. */

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leaveToGame } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/writing/field';
import { FormScreen, Problem, useSave } from '@/components/page/form-screen';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { useUndo } from '@/components/ui/undo';
import { ValidationError } from '@/domain/basics/errors';
import {
  isForgotten,
  runningPlay,
  sittingLength,
  sittingPlays,
  toMinutes,
  totalLength,
  type PlayTime,
} from '@/domain/sessions/play-time';
import { describePlayTime, parsePlayTime, toTimeFields } from '@/domain/sessions/session';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { useGame, usePlayTime } from '@/state/records';
import { space } from '@/theme';

/** Corrects how long a game was played. */
export default function TimeScreen() {
  // `ending` comes from End session, which goes on to the note after this.
  const { id, ending } = useLocalSearchParams<{ id: string; ending?: string }>();
  const game = useGame(id);
  const time = usePlayTime(id);
  if (!game || !time) return <Screen />;
  return <TimeForm id={id} title={game.title} time={time} ending={Boolean(ending)} />;
}

/** Minutes a tap adds to a session or takes off it. */
const steps = [-1, 1, -5, 5];

/** What a tap adds to the total, for a time the clock wasn't on. */
const forgotten = { '+15 min': 15, '+30 min': 30, '+1 h': 60 };

type Typed = { hours: string; minutes: string };

type FormProps = { id: string; title: string; time: PlayTime; ending: boolean };

/** The form itself, for the session of now and for the game as a whole. */
function TimeForm({ id, title, time, ending }: FormProps) {
  const { playTime } = useJournal();
  const offer = useUndo();
  const { saving, problem, run, clearProblem } = useSave();
  // What it was when the page opened. A running timer keeps counting behind it.
  const [start] = useState(() => {
    const now = Date.now();
    const running = runningPlay(time);
    const isLate = running !== null && isForgotten(running, now);
    const sitting = toMinutes(sittingLength(time, now));
    return {
      isLate,
      sitting,
      total: toMinutes(totalLength(time, now)),
      hasSitting: sittingPlays(time).length > 0,
    };
  });
  // Null until the player changes it, so only that is saved.
  const [sitting, setSitting] = useState<Typed | null>(null);
  const [total, setTotal] = useState<Typed | null>(null);
  /** Minutes from the buttons. The clock keeps its seconds this way, and what it counts meanwhile. */
  const [moved, setMoved] = useState(0);
  const close = () => leaveToGame(id);

  // The buttons with minutes. While the boxes are untouched they move the clock, and after that the boxes.
  const move = (by: number) => {
    buzz('pick');
    clearProblem();
    if (!sitting) return setMoved((old) => Math.max(-start.sitting, old + by));
    const typed = Number(sitting.hours || 0) * 60 + Number(sitting.minutes || 0);
    setSitting(toTimeFields(Math.max(0, (Number.isFinite(typed) ? typed : 0) + by)));
  };

  const addToTotal = (by: number) => {
    buzz('pick');
    clearProblem();
    const typed = total ? Number(total.hours || 0) * 60 + Number(total.minutes || 0) : start.total;
    setTotal(toTimeFields((Number.isFinite(typed) ? typed : 0) + by));
  };

  // Only what was changed is saved, because the timer may have gone on counting meanwhile.
  const save = () =>
    run(async () => {
      const minutes = sitting && (parsePlayTime(sitting.hours, sitting.minutes) ?? 0);
      const all = total && (parsePlayTime(total.hours, total.minutes, 99_999) ?? 0);
      if (start.isLate && minutes === null) {
        throw new ValidationError('Write how long you played, or tap Still playing.');
      }
      if (minutes !== null) await playTime.setSitting(id, minutes);
      else if (moved) await playTime.moveSitting(id, moved);
      if (all !== null) await playTime.setTotal(id, all);
      if (ending) router.replace({ pathname: '/game/[id]/stop', params: { id, ended: 'paused' } });
      else close();
      if (moved && minutes === null && all === null && !ending) {
        const words = moved > 0 ? 'Added' : 'Took off';
        offer(`${words} ${describePlayTime(Math.abs(moved))}`, () => playTime.moveSitting(id, -moved));
      }
    });

  const fields = (name: string, value: Typed, onChange: (value: Typed) => void) => (
    <View style={styles.time}>
      {(['hours', 'minutes'] as const).map((part) => (
        <View key={part} style={styles.half}>
          <Field
            label={`${name}, ${part}`}
            placeholder="0"
            keyboardType="number-pad"
            maxLength={5}
            value={value[part]}
            onChangeText={(text) => {
              clearProblem();
              onChange({ ...value, [part]: text });
            }}
          />
        </View>
      ))}
    </View>
  );

  return (
    <FormScreen title={title} onCancel={close}>
      <Panel main label={start.isLate ? 'Still playing?' : 'Play time'}>
        {start.isLate && (
          <>
            <AppText>{`The timer has been on for ${describePlayTime(start.sitting)}. How long did you play?`}</AppText>
            <Button
              label="Still playing"
              kind="quiet"
              disabled={saving}
              onPress={() =>
                run(async () => {
                  await playTime.keepGoing(id);
                  close();
                })
              }
            />
          </>
        )}
        {(start.hasSitting || start.isLate) &&
          fields(
            'This session',
            sitting ?? (start.isLate ? { hours: '', minutes: '' } : toTimeFields(start.sitting + moved)),
            setSitting,
          )}
        {start.hasSitting && !start.isLate && (
          <View style={styles.steps}>
            {steps.map((by) => (
              <View key={by} style={styles.step}>
                <Button
                  label={`${by < 0 ? '−' : '+'}${Math.abs(by)} min`}
                  accessibilityLabel={`${by < 0 ? 'Take off' : 'Add'} ${describePlayTime(Math.abs(by))}`}
                  kind="quiet"
                  small
                  onPress={() => move(by)}
                />
              </View>
            ))}
          </View>
        )}
        {!start.isLate && fields('Total', total ?? toTimeFields(Math.max(0, start.total + moved)), setTotal)}
        {!start.isLate && !start.hasSitting && (
          <>
            <AppText variant="small">Played without starting the clock? Add it here.</AppText>
            <View style={styles.steps}>
              {Object.entries(forgotten).map(([label, by]) => (
                <View key={label} style={styles.add}>
                  <Button
                    label={label}
                    accessibilityLabel={`Add ${describePlayTime(by)} to the total`}
                    kind="quiet"
                    small
                    onPress={() => addToTotal(by)}
                  />
                </View>
              ))}
            </View>
          </>
        )}
        {!start.isLate && (
          <AppText variant="small">Put hours from before you had this app in the total.</AppText>
        )}
        <Problem text={problem} />
        <Button label="Save" disabled={saving} onPress={save} />
      </Panel>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  // One name can take two lines where the other takes one.
  time: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  steps: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // Two in a row: less on the left, more on the right.
  step: { flexGrow: 1, flexBasis: '40%' },
  add: { flexGrow: 1 },
  half: { flex: 1 },
});
