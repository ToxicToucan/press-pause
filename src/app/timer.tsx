import { router } from "expo-router";
import { View } from "react-native";

import { AppText } from "@/components/app-text";
import { BackLink } from "@/components/back-link";
import { Panel } from "@/components/panel";
import { Screen } from "@/components/screen";
import { SwitchRow } from "@/components/switch-row";
import { openTime } from "@/components/timer";
import { useUndo } from "@/components/undo";
import { useTurn } from "@/components/use-turn";
import { glance } from "@/state/glance";
import { useJournal, useOutside, useTimed } from "@/state/journal-provider";

/** The clock of a session, and what shows of it outside the app. */
export default function TimerScreen() {
  const timed = useTimed();
  const outside = useOutside();
  const { playTime } = useJournal();
  const offer = useUndo();
  const turn = useTurn();
  const time = async (on: boolean) => {
    const forgotten = await playTime.setTimed(on);
    if (forgotten) openTime(forgotten.gameId);
  };
  return (
    <Screen>
      <BackLink
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/more")
        }
      />
      <AppText variant="screenTitle">
        {glance ? "Timer and widget" : "Timer"}
      </AppText>
      <Panel main label="Sessions">
        <SwitchRow
          label="Time my sessions"
          on={timed}
          onChange={(on) =>
            void time(on).catch(() =>
              offer("That didn't save", () => time(on), "Try again"),
            )
          }
        />
        <AppText variant="small">
          {timed === false
            ? "Let’s play! and I’m done work without a clock. The time you already have stays."
            : "Let’s play! starts a clock, and I’m done stops it."}
        </AppText>
      </Panel>
      {glance && timed && (
        <Panel label="Outside the app">
          <View>
            <SwitchRow
              label="Session timer in the Island"
              hint="It shows on the Lock Screen too."
              on={outside?.island}
              onChange={(on) => turn("islandTimer", on)}
            />
            {outside?.island && (
              <SwitchRow
                label="Game's name on the Lock Screen"
                hint="Its picture shows too. Anyone who picks up your phone can see them."
                on={outside.named}
                onChange={(on) => turn("namedWhenLocked", on)}
              />
            )}
          </View>
          <AppText variant="small">
            {outside?.island
              ? "The timer shows on the Lock Screen too. With the name on, the game’s picture shows there as well, and anyone who picks up your phone can see them."
              : "The timer would show on the Lock Screen too."}
          </AppText>
        </Panel>
      )}
      {glance && (
        <Panel label="Widget">
          <AppText>
            {glance.canShare()
              ? "There is a widget with your current game and what’s next. Hold an empty spot on the Home Screen, tap Edit, then Add Widget."
              : "The Home Screen widget can’t show your game here, because of the way this copy of the app was signed."}
          </AppText>
        </Panel>
      )}
    </Screen>
  );
}
