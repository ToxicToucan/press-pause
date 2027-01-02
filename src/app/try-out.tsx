/** Does it work? Only in the owner's own copies. */

import { setStringAsync } from 'expo-clipboard';
import { modelName, osName, osVersion } from 'expo-device';
import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { BackLink } from '@/components/tabs/back-link';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Chip, Chips } from '@/components/ui/chip';
import { useUndo } from '@/components/ui/undo';
import { Field } from '@/components/writing/field';
import { appInfo } from '@/config/app-info';
import { tryOuts, writeTryOuts, type TryOutAnswer, type TryOutAnswers } from '@/domain/app/try-out';
import { useDraft } from '@/state/drafts';
import { space } from '@/theme';

/** What still has to be tried on a real phone, with two keys for each and one message for all of it. */
export default function TryOutScreen() {
  const { saved, keep } = useDraft<TryOutAnswers>('try-out');
  const [changed, setChanged] = useState<TryOutAnswers | null>(null);
  const [note, setNote] = useState<{ text: string; problem?: boolean } | null>(null);
  const offer = useUndo();
  if (saved === undefined) return <Screen />;

  const answers = changed ?? saved ?? {};
  const set = (next: TryOutAnswers) => {
    setChanged(next);
    setNote(null);
    void keep(next);
  };
  const count = Object.keys(answers).length;
  const all = tryOuts.reduce((total, { things }) => total + things.length, 0);
  const words = () =>
    writeTryOuts(answers, {
      app: appInfo.name,
      version: appInfo.version,
      build: appInfo.build,
      phone: modelName,
      system: [osName, osVersion].filter(Boolean).join(' '),
    });
  const send = () =>
    void Share.share({ message: words() }).catch(() =>
      setNote({ text: "That didn't open. Copy the answers instead.", problem: true }),
    );
  async function copy() {
    const done = await setStringAsync(words()).catch(() => false);
    setNote(
      done
        ? { text: 'Copied. Paste it in the chat with Claude.' }
        : { text: "That didn't copy. Try again.", problem: true },
    );
  }

  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">Does it work?</AppText>
      <Panel main label="Your answers" note={`${count} of ${all}`}>
        <AppText>
          None of these was confirmed on your iPhone yet. Try what you like, in any order, and send all
          answers in one go.
        </AppText>
        <Button
          label="Copy my answers"
          why={count === 0 && 'Tap Works or Doesn’t under something first.'}
          onPress={() => void copy()}
        />
        {count > 0 && <Button label="Send them" kind="quiet" onPress={send} />}
        {note && (
          <AppText tone={note.problem ? 'danger' : undefined} accessibilityLiveRegion="polite">
            {note.text}
          </AppText>
        )}
        {count > 0 && (
          <Button
            label="Start over"
            accessibilityHint="Takes all answers away. You can undo it."
            kind="quiet"
            onPress={() => {
              set({});
              offer('Took all answers away', async () => set(answers));
            }}
          />
        )}
      </Panel>
      {tryOuts.map(({ part, things }) => (
        <Panel
          key={part}
          label={part}
          note={`${things.filter(({ id }) => answers[id]).length} of ${things.length}`}>
          {things.map(({ id, label, how }) => (
            <TryOut
              key={id}
              label={label}
              how={how}
              answer={answers[id]}
              onAnswer={(answer) => {
                const next = { ...answers };
                if (answer) next[id] = answer;
                else delete next[id];
                set(next);
              }}
            />
          ))}
        </Panel>
      ))}
    </Screen>
  );
}

type TryOutProps = {
  label: string;
  how: string;
  answer: TryOutAnswer | undefined;
  onAnswer: (answer: TryOutAnswer | null) => void;
};

/** One thing to try. A second tap on the same key takes the answer back. */
function TryOut({ label, how, answer, onAnswer }: TryOutProps) {
  const say = (works: boolean) =>
    onAnswer(answer?.works === works ? null : { ...answer, works, build: appInfo.build });
  return (
    <View style={styles.thing}>
      <View>
        <AppText>{label}</AppText>
        <AppText variant="small">{how}</AppText>
      </View>
      <Chips accessibilityRole="radiogroup" accessibilityLabel={label}>
        <Chip role="radio" label="Works" selected={answer?.works === true} onPress={() => say(true)} />
        <Chip role="radio" label="Doesn’t" selected={answer?.works === false} onPress={() => say(false)} />
      </Chips>
      {answer?.works === false && (
        <Field
          label="What happened? (optional)"
          lines={2}
          autoCapitalize="sentences"
          autoCorrect
          value={answer.note ?? ''}
          onChangeText={(text) => onAnswer({ ...answer, note: text })}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ thing: { gap: space.sm } });
