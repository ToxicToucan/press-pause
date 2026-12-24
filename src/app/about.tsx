import { router } from "expo-router";
import { openBrowserAsync } from "expo-web-browser";
import { View } from "react-native";

import { AppText } from "@/components/app-text";
import { BackLink } from "@/components/back-link";
import { Line } from "@/components/line";
import { LinkRow } from "@/components/link-row";
import { Panel } from "@/components/panel";
import { Screen } from "@/components/screen";
import { appInfo } from "@/config/app-info";
import { hasLookup } from "@/state/lookup";
import { latestSchemaVersion } from "@/storage/migrations";

/** Which version this is, and whose work is in it. */
export default function AboutScreen() {
  return (
    <Screen>
      <BackLink
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/more")
        }
      />
      <AppText variant="screenTitle">About</AppText>
      <Panel main label={appInfo.name}>
        <View>
          <Line label="Version" value={appInfo.version} />
          <Line label="Journal format" value={String(latestSchemaVersion)} />
          {hasLookup && (
            <LinkRow
              label="Game data from"
              value="IGDB.com"
              onPress={() =>
                void openBrowserAsync("https://www.igdb.com").catch(
                  () => undefined,
                )
              }
            />
          )}
          <LinkRow
            label="Credits"
            about="Whose work is in the app"
            onPress={() => router.push("/credits")}
          />
        </View>
        {appInfo.isExpoGo && (
          <AppText variant="small">
            This is a test build running in Expo Go. It needs your PC to open.
            Once it&apos;s open, adding and reading games works without a
            connection.
          </AppText>
        )}
      </Panel>
    </Screen>
  );
}
