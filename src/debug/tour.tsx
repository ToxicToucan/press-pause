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
      for (const title of ['Tidewatch', 'The Ninth Orchard', 'Emberfall', 'Lantern Hollow']) {
        await journal.games.add({ title });
        await pause(30);
      }
      await go('/');
      await go('/library');
      await go('/more');
      const [game] = await journal.games.list();
      const params = { id: game.id };
      await go('/library');
      await go({ pathname: '/game/[id]', params });
      await go({ pathname: '/game/[id]/write', params: { ...params, kind: 'discovery' } }, 9000);
      router.back();
      const door = await journal.entries.add({
        gameId: game.id,
        kind: 'discovery',
        text: 'Weird door near waterfall',
      });
      await journal.entries.add({ gameId: game.id, kind: 'todo', text: 'Find the key', sourceId: door.id });
      await journal.entries.add({
        gameId: game.id,
        kind: 'note',
        text: 'The ferryman only talks at night. Bring him the lantern after the second bell.',
      });
      setStep('journal filled');
      await pause(7000);
      await go({ pathname: '/game/[id]/write', params: { ...params, entry: door.id } });
      router.back();
      await pause(2000);
      router.back();
      setStep('back in library');
      await pause(5000);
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
