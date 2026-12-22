import { useVerticalBarEdgeIOS } from 'expo-status-bar';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useJournal } from '@/state/journal-provider';

// Temporary: walks the app by itself so CI can photograph it.
export const touring = process.env.EXPO_PUBLIC_TOUR === '1';
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function Tour() {
  const journal = useJournal();
  const [step, setStep] = useState('start');
  const { top, right, bottom, left } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const edge = useVerticalBarEdgeIOS();
  useEffect(() => {
    void (async () => {
      const go = async (path: Href, ms = 7000) => {
        router.navigate(path);
        setStep(String(typeof path === 'string' ? path : path.pathname));
        await pause(ms);
      };
      await pause(200);
      await go('/library');
      for (const title of ['Lantern Hollow', 'Tidewatch', 'The Ninth Orchard', 'Emberfall']) {
        await journal.games.add({ title });
      }
      await go('/');
      await go('/library');
      await go('/more');
      await go('/library');
      const [game] = await journal.games.list();
      await go({ pathname: '/game/[id]', params: { id: game.id } });
      router.back();
      setStep('back in library');
      await pause(7000);
      await go('/colors');
      await journal.settings.set('theme', 'beige');
      setStep('beige, phone dark');
      await pause(7000);
      router.back();
      await go('/library');
      setStep('finished');
    })();
  }, [journal]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 20, bottom: 8 }}>
      <Text style={{ fontSize: 13, backgroundColor: 'white', color: 'black' }}>
        {`${step} T${top} R${right} B${bottom} L${left} ${edge} ${width}x${height}`}
      </Text>
    </View>
  );
}
