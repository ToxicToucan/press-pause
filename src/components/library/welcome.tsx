/** Home before there is a game in it. */

import { router } from 'expo-router';
import { View } from 'react-native';

import { Screen } from '@/components/page/screen';
import { PauseMark } from '@/components/session/pause-mark';
import { useStartTour } from '@/components/tour/tour';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { appInfo } from '@/config/app-info';
import { space } from '@/theme';

import { StepButtons } from './home-history';

export const addGame = () => router.push('/add-game');

/** Home before there is a game. */
export function Welcome() {
  const startTour = useStartTour();
  return (
    <Screen>
      {/* The last game can be deleted by mistake too. */}
      <StepButtons isApart />
      <View style={{ flex: 1, justifyContent: 'center', gap: space.lg }}>
        <PauseMark height={80} />
        <AppText variant="screenTitle">{appInfo.tagline}</AppText>
        <AppText tone="textMuted">
          Notes, to-dos, maps and characters for every game, in one place. Start with a game you&apos;re
          playing, or one you put down ages ago. A title is enough.
        </AppText>
      </View>
      <Button label="Add a game" onPress={addGame} />
      <Button
        label="Show me around"
        kind="quiet"
        accessibilityHint="A short tour with a made-up game. You can stop it at any step."
        onPress={() => void startTour()}
      />
    </Screen>
  );
}

/** The game being played, then every game on a shelf. */
