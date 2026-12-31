/** The settings for scripts. */

import { router } from 'expo-router';

import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Chip, Chips } from '@/components/ui/chip';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { SwitchRow } from '@/components/ui/switch-row';
import { useUndo } from '@/components/ui/undo';
import { useSwitchSetting } from '@/components/ui/use-switch-setting';
import { scriptLengths, talkSpeeds, type TalkSpeed } from '@/domain/writing/script';
import { useJournal } from '@/state/journal-context';
import { useScriptChoices, useScripts } from '@/state/preferences';

/** The Script tab on or off, and what its times go by. */
export default function ScriptsScreen() {
  const { settings } = useJournal();
  const isOn = useScripts();
  const choices = useScriptChoices();
  const turn = useSwitchSetting();
  const offer = useUndo();
  const set = (key: 'scriptSpeed' | 'scriptLength', value: string) => {
    const save = () => settings.set(key, value);
    save().catch(() => offer("That didn't save", save, 'Try again'));
  };
  if (!choices) return <Screen />;
  const { speed, length } = choices;
  return (
    <Screen>
      <BackLink onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} />
      <AppText variant="screenTitle">Scripts</AppText>
      <Panel main label="Scripts">
        <SwitchRow label="Write scripts" on={isOn} onChange={(on) => turn('scripts', on)} />
        <AppText variant="small">
          Gives every game a Script tab, for a review or a video essay. Turning it off keeps what you wrote.
        </AppText>
      </Panel>
      {isOn && (
        <>
          <Panel label="How fast you talk">
            <Chips accessibilityRole="radiogroup">
              {(Object.keys(talkSpeeds) as TalkSpeed[]).map((one) => (
                <Chip
                  key={one}
                  role="radio"
                  label={talkSpeeds[one].label}
                  selected={speed === one}
                  onPress={() => set('scriptSpeed', one)}
                />
              ))}
            </Chips>
            <AppText variant="small">
              {`${talkSpeeds[speed].words} words a minute. This is only for the times in a script.`}
            </AppText>
          </Panel>
          <Panel label="Length to aim for">
            <Chips accessibilityRole="radiogroup">
              {[null, ...scriptLengths].map((minutes) => (
                <Chip
                  key={minutes}
                  role="radio"
                  label={minutes ? `${minutes} min` : 'None'}
                  accessibilityLabel={minutes ? `${minutes} minutes` : 'None'}
                  selected={length === minutes}
                  onPress={() => set('scriptLength', minutes ? String(minutes) : '')}
                />
              ))}
            </Chips>
          </Panel>
        </>
      )}
    </Screen>
  );
}
