import { router } from "expo-router";
import { View } from "react-native";

import { AppText } from "@/components/app-text";
import { BackLink } from "@/components/back-link";
import { Line } from "@/components/line";
import { LinkRow } from "@/components/link-row";
import { LockSwitch } from "@/components/lock-switch";
import { Panel } from "@/components/panel";
import { Screen } from "@/components/screen";
import { appLock } from "@/state/app-lock";

/** Who can open the journal, and where it is kept. */
export default function LockScreen() {
  return (
    <Screen>
      <BackLink
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/more")
        }
      />
      <AppText variant="screenTitle">Lock and privacy</AppText>
      {appLock && (
        <Panel main label="Lock">
          <LockSwitch />
        </Panel>
      )}
      <Panel label="Privacy">
        <View>
          <Line label="Your journal is kept" value="On this phone only" />
          <LinkRow
            label="Privacy"
            about="What the app does with what you write"
            onPress={() => router.push("/privacy")}
          />
        </View>
      </Panel>
    </Screen>
  );
}
