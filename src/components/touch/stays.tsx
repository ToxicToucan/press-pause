/** What can still be used while the buttons around it are away, as in Focus Mode. */

import { createContext, use, type PropsWithChildren } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTouchOrMouse } from './touch-or-mouse';

const nothing = () => undefined;

/** Told of each touch on something that stays, before the page around it hears of it. */
export const StaysContext = createContext<() => void>(nothing);

/** A tap in it does its own job and doesn't bring the other buttons back. */
export function Stays({ style, children }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const tell = use(StaysContext);
  const touches = useTouchOrMouse({ onTouchStart: tell, onTouchMove: nothing, onTouchEnd: nothing });
  return (
    <View style={style} {...touches}>
      {children}
    </View>
  );
}
