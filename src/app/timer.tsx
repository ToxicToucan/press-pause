/** The settings for the timer and the widget. */

import { router } from 'expo-router';
import { View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { isAndroid } from '@/config/phone';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { LinkRow } from '@/components/ui/link-row';
import { SwitchRow } from '@/components/ui/switch-row';
import { openTime } from '@/components/session/timer';
import { useUndo } from '@/components/ui/undo';
import { useSwitchSetting } from '@/components/ui/use-switch-setting';
import { PcTimerPanels } from '@/components/session/pc-timer';
import { glance } from '@/state/glance';
import { hasAppShortcuts } from '@/state/asked-outside';
import { useJournal } from '@/state/journal-context';
import { useOutside, useScreenStaysOn, useTimed } from '@/state/preferences';

/** The clock of a session, and what shows of it outside the app. */
export default function TimerScreen() {
  const timed = useTimed();
  const outside = useOutside();
  const staysOn = useScreenStaysOn();
  const { playTime } = useJournal();
  const offer = useUndo();
  const turn = useSwitchSetting();
  // Turning the timer off stops a clock that still runs. If that one was left on for hours, nothing changes
  // yet, and its page opens to ask how long they really played.
  const time = async (on: boolean) => {
    const forgotten = await playTime.setTimed(on);
    if (forgotten) openTime(forgotten.gameId);
  };
  return (
    <Screen>
      <BackLink onPress={() => leavePage('/more')} />
      <AppText variant="screenTitle">{glance ? 'Timer and widget' : 'Timer'}</AppText>
      <Panel main label="Sessions">
        <SwitchRow
          label="Time my sessions"
          on={timed}
          onChange={(on) => void time(on).catch(() => offer("That didn't save", () => time(on), 'Try again'))}
        />
        <AppText variant="small">
          {timed === false
            ? 'Start session and I’m done work without a clock. The time you already have stays.'
            : 'Start session starts a clock, and I’m done stops it.'}
        </AppText>
        {timed && (
          <SwitchRow
            label="Keep the screen on while playing"
            hint="It uses more battery."
            on={staysOn}
            onChange={(on) => turn('screenStaysOn', on)}
          />
        )}
        {timed && (
          <AppText variant="small">
            {staysOn
              ? 'The screen stays on while the timer runs and the app is open. Pausing lets it go dark again. It uses more battery.'
              : 'For notes and maps beside you while you play. It would use more battery.'}
          </AppText>
        )}
      </Panel>
      {timed && <PcTimerPanels />}
      {glance && timed && (
        <Panel label="Outside the app">
          <View>
            <SwitchRow
              label={isAndroid ? 'Session timer in a notification' : 'Session timer in the Island'}
              hint="It shows on the Lock Screen too."
              on={outside?.island}
              onChange={(on) => turn('islandTimer', on)}
            />
            {outside?.island && (
              <SwitchRow
                label="Game's name on the Lock Screen"
                hint="Its picture shows too. Anyone who picks up your phone can see them."
                on={outside.named}
                onChange={(on) => turn('namedWhenLocked', on)}
              />
            )}
          </View>
          <AppText variant="small">
            {outside?.island
              ? 'The timer shows on the Lock Screen too. With the name on, anyone who picks up your phone can see the game’s name and picture.'
              : 'The timer would show on the Lock Screen too.'}
          </AppText>
        </Panel>
      )}
      {hasAppShortcuts && (
        <Panel label="Without opening the app first">
          <LinkRow
            label="Siri and the Action button"
            about="Start, pause and end, or hear your recap"
            onPress={() => router.push('/siri')}
          />
        </Panel>
      )}
      {glance && (
        <Panel label="Widget">
          <AppText>
            {glance.canShare()
              ? 'There is a widget with your current game and what’s next. Hold an empty spot on the Home Screen, tap ' +
                (isAndroid ? 'Widgets, then find this app.' : 'Edit, then Add Widget.')
              : 'The Home Screen widget can’t show your game here, because of the way this copy of the app was signed.'}
          </AppText>
        </Panel>
      )}
    </Screen>
  );
}
