/** Shows once in a while that a swipe turns the chosen box: it turns a little, and a streak goes over it. */

import { useEffect, useEffectEvent, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { isMotionReduced } from '@/state/haptics';
import { useTheme } from '@/theme';

import { useAnimatedNumber } from '@/components/touch/motion';
import { peekMs } from './moving-box';

/** By then a box that was let go stands on its shelf. */
const startsAfterMs = 700;

type Hint = { onShown: () => void };

/** Whether the box shows it now. `hint` is there while it is the chosen one. */
export function useTurnHint(hint: Hint | undefined): boolean {
  const [isOn, setIsOn] = useState(false);
  const isWanted = hint !== undefined && !isMotionReduced();
  const shown = useEffectEvent(() => hint?.onShown());
  useEffect(() => {
    if (!isWanted) return;
    let ends: ReturnType<typeof setTimeout> | undefined;
    const starts = setTimeout(() => {
      setIsOn(true);
      ends = setTimeout(() => {
        setIsOn(false);
        // Only now, because the last one would otherwise take itself away.
        shown();
      }, peekMs);
    }, startsAfterMs);
    return () => {
      clearTimeout(starts);
      clearTimeout(ends);
      setIsOn(false);
    };
  }, [isWanted]);
  return isOn && isWanted;
}

const dot = 4;
const size = { wide: 9, high: 7 };

/** Three lines of dots that go over the box the way a finger would. */
export function Streak({ wide, tall, isBack }: { wide: number; tall: number; isBack: boolean }) {
  const { colors } = useTheme();
  const at = useAnimatedNumber(0);
  useEffect(() => {
    const goes = Animated.timing(at, {
      toValue: 1,
      duration: 480,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    goes.start();
    return () => goes.stop();
  }, [at]);
  // From just outside one side of the box to just outside the other.
  const far = (wide / 2 + 20) * (isBack ? -1 : 1);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={[styles.middle, { left: wide / 2, top: tall / 2 }]}>
      <Animated.View
        style={{
          opacity: at.interpolate({ inputRange: [0, 0.25, 0.7, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateX: at.interpolate({ inputRange: [0, 1], outputRange: [-far, far] }) },
            { scaleX: isBack ? -1 : 1 },
          ],
        }}>
        <Svg
          width={size.wide * dot}
          height={size.high * dot}
          viewBox={`0 0 ${size.wide} ${size.high}`}
          style={{ marginLeft: (-size.wide * dot) / 2, marginTop: (-size.high * dot) / 2 }}>
          <Path fill={colors.line} d="M3 0h6v3h-6zM0 2h9v3h-9zM2 4h7v3h-7z" opacity={0.7} />
          <Path fill="#ffffff" d="M4 1h4v1h-4zM1 3h7v1h-7zM3 5h5v1h-5z" />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ middle: { position: 'absolute', width: 0, height: 0 } });
