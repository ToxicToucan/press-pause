import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/components/tab-bar';
import { useVariant } from '@/debug/tour';
import { useTheme } from '@/theme';
import { useLayout } from '@/theme/layout';

export default function TabsLayout() {
  const { colors } = useTheme();
  const { rail } = useLayout();
  const variant = useVariant();
  return (
    <Tabs
      key={variant}
      detachInactiveScreens={variant !== 'attached'}
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: rail ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: colors.background },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </Tabs>
  );
}
