/** The four main tabs. */

import { TopTabs } from 'expo-router/js-top-tabs';
import { View } from 'react-native';

import { AboveTabsBar } from '@/components/session/session-bar';
import { TabBackPage, TabBacks } from '@/components/tabs/strip-back';
import { TabBar } from '@/components/tabs/tab-bar';
import { mainTabs } from '@/config/main-tabs';
import { useTheme } from '@/theme';
import { useLayout, useRailWidth } from '@/theme/layout';

/** Our own bar goes where it fits. Swiping doesn't change pages, so it is free for the boxes. */
export default function TabsLayout() {
  const { colors } = useTheme();
  const { rail } = useLayout();
  const railWidth = useRailWidth();
  // Each page gets the full width of the navigator, so a bar beside the pages has
  // to sit outside it. TabBar places itself in this margin.
  const beside = rail && {
    overflow: 'visible' as const,
    [rail === 'left' ? 'marginLeft' : 'marginRight']: railWidth,
  };
  return (
    <View style={{ flex: 1, overflow: 'hidden', backgroundColor: colors.background }}>
      <TabBacks>
        <TopTabs
          style={[{ backgroundColor: colors.background }, beside]}
          tabBarPosition="bottom"
          // The same as usual on an iPhone. On a PC the usual one takes the cursor out of a box that just opened.
          keyboardDismissMode="on-drag"
          tabBar={(props) => <TabBar {...props} />}
          screenLayout={({ children, route }) => (
            <TabBackPage tab={route.name}>
              <AboveTabsBar>{children}</AboveTabsBar>
            </TabBackPage>
          )}
          screenOptions={{ swipeEnabled: false, sceneStyle: { backgroundColor: colors.background } }}>
          <TopTabs.Screen name="index" options={{ title: mainTabs.index }} />
          <TopTabs.Screen name="inbox" options={{ title: mainTabs.inbox }} />
          <TopTabs.Screen name="player" options={{ title: mainTabs.player }} />
          <TopTabs.Screen name="more" options={{ title: mainTabs.more }} />
        </TopTabs>
      </TabBacks>
    </View>
  );
}
