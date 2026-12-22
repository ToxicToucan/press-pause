import { router } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Temporary: walks the tabs by itself so CI can photograph them.
export type Variant = 'plain' | 'attached' | 'shielded';
export const touring = process.env.EXPO_PUBLIC_TOUR === '1';

let variant: Variant = 'plain';
const listeners = new Set<() => void>();
export const useVariant = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => variant,
  );

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function Tour() {
  const [step, setStep] = useState('start');
  const { top, right, bottom, left } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  useEffect(() => {
    void (async () => {
      await pause(6000);
      for (const next of ['plain', 'attached', 'shielded'] as const) {
        variant = next;
        listeners.forEach((listener) => listener());
        for (const [index, path] of (['/', '/library', '/', '/library', '/more', '/library'] as const).entries()) {
          router.navigate(path);
          setStep(`${next} ${index} ${path}`);
          await pause(4500);
        }
      }
      setStep('finished');
    })();
  }, []);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 20, bottom: 130 }}>
      <Text style={{ fontSize: 18, backgroundColor: 'white', color: 'black' }}>
        {`${step}\nT${top} R${right} B${bottom} L${left}  ${width}x${height}`}
      </Text>
    </View>
  );
}
