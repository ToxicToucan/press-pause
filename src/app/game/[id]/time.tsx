import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { FormScreen, Problem, useSave } from '@/components/form-screen';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { backTo } from '@/components/world-links';
import { ValidationError } from '@/domain/errors';
import { isForgotten, runningPlay, sittingLength, toMinutes, totalLength } from '@/domain/play-time';
import type { PlayTime } from '@/domain/play-time';
import { describePlayTime, parsePlayTime, toTimeFields } from '@/domain/session';
import { useGame, useJournal, usePlayTime } from '@/state/journal-provider';
import { space } from '@/theme';

export default function TimeScreen() {
  // `ending` comes from End session, which goes on to the note after this.
  const { id, ending } = useLocalSearchParams<{ id: string; ending?: string }>();
  const game = useGame(id);
  const time = usePlayTime(id);
  if (!game || !time) return <Screen />;
  return <TimeForm id={id} title={game.title} time={time} ending={Boolean(ending)} />;
}

type Typed = { hours: string; minutes: string };

type FormProps = { id: string; title: string; time: PlayTime; ending: boolean };

function TimeForm({ id, title, time, ending }: FormProps) {
  const { playTime } = useJournal();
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
      hasSitting: sittingLength(time, now) > 0,
    };
  });
  // Null until the player changes it, so only that is saved.
  const [sitting, setSitting] = useState<Typed | null>(null);
  const [total, setTotal] = useState<Typed | null>(null);
  const close = () => backTo(() => router.replace({ pathname: '/game/[id]', params: { id } }));

  const save = () =>
    run(async () => {
      const minutes = sitting && (parsePlayTime(sitting.hours, sitting.minutes) ?? 0);
      const all = total && (parsePlayTime(total.hours, total.minutes, 99_999) ?? 0);
      if (start.isLate && minutes === null) {
        throw new ValidationError('Write how long you played, or tap Still playing.');
      }
      if (minutes !== null) await playTime.setSitting(id, minutes);
      if (all !== null) await playTime.setTotal(id, all);
      if (ending) router.replace({ pathname: '/game/[id]/stop', params: { id, ended: 'paused' } });
      else close();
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
            sitting ?? (start.isLate ? { hours: '', minutes: '' } : toTimeFields(start.sitting)),
            setSitting,
          )}
        {!start.isLate && fields('Total', total ?? toTimeFields(start.total), setTotal)}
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
  time: { flexDirection: 'row', gap: space.md },
  half: { flex: 1 },
});
