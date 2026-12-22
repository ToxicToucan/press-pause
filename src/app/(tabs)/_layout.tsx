import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/components/tab-bar';
import { useTheme } from '@/theme';
import { TabbedScreen, useLayout } from '@/theme/layout';

export default function TabsLayout() {
  const { colors } = useTheme();
  const { rail } = useLayout();
  return (
    <Tabs
      screenLayout={({ children }) => <TabbedScreen value={true}>{children}</TabbedScreen>}
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: rail ?? 'bottom',
        sceneStyle: { backgroundColor: colors.background },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </Tabs>
  );
}
