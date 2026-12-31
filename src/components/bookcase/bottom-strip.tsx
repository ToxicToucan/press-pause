/** The thin black strip at the bottom of a box: logo, age rating, small print, seal and bar code. */

import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/ui/app-text';
import { shortPlatform } from '@/domain/games/platform';
import type { Game } from '@/domain/games/game';
import { smallPrintOf } from '@/domain/shelves/small-print';
import { borderWidth, space } from '@/theme';
import { inkOn } from '@/theme/ink';

import type { BoxLooks } from './box';
import { ConsoleLogo } from './console-logo';

/** The same lines for the same title, only to look like the back of a box. */
function barsOf(title: string) {
  let seed = [...title].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 99_991, 7);
  let path = '';
  for (let x = 0; x < 62;) {
    seed = (seed * 137 + 11) % 99_991;
    const wide = 1 + (seed % 3);
    path += `M${x} 0h${wide}v30h-${wide}z`;
    x += wide + 1 + (Math.floor(seed / 7) % 3);
  }
  return path;
}

const height = 24;
/** A round seal with a notched edge, and the pause sign cut out of it, on 12 by 12 squares. */
const seal =
  'M4 0h1v1h2v-1h1v1h2v1h1v2h1v1h-1v2h1v1h-1v2h-1v1h-2v1h-1v-1h-2v1h-1v-1h-2v-1h-1v-2h-1v-1h1v-2h-1v-1h1v-2h1v-1h2zM4 3v6h1v-6zM7 3v6h1v-6z';

type Props = {
  game: Pick<Game, 'title' | 'platform'>;
  joke: BoxLooks['joke'];
  colors: BoxLooks['colors'];
};

/** Every game has all of it, so the strip is never empty. What has no room is left out whole. */
export function BottomStrip({ game: { title, platform }, joke, colors }: Props) {
  const [, bright, light, dark] = colors;
  const print = inkOn(dark, light);
  const { letter, rating, code, warning } = smallPrintOf(title, platform && shortPlatform(platform));
  // Two tiny lines under each other, as in the small print of a real box.
  const lines = (first: string, second: string) => (
    // The small print is only for the eye, so VoiceOver skips it.
    <View>
      {[first, second].map((line) => (
        <AppText
          key={line}
          variant="small"
          numberOfLines={1}
          maxFontSizeMultiplier={1}
          style={[styles.tiny, { color: print }]}>
          {line}
        </AppText>
      ))}
    </View>
  );
  return (
    <View style={[styles.strip, { backgroundColor: dark }]}>
      {joke && <ConsoleLogo joke={joke} colors={colors} height={height} />}
      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.middle}>
        <View style={styles.rating}>
          <View style={[styles.badge, { backgroundColor: print }]}>
            <AppText variant="label" maxFontSizeMultiplier={1} style={[styles.letter, { color: dark }]}>
              {letter}
            </AppText>
          </View>
          {lines(rating, code)}
        </View>
        {lines(...warning)}
        {joke && lines(joke.slogan, 'Printed in your pocket.')}
      </View>
      <Svg width={height} height={height} viewBox="0 0 12 12">
        <Path d={seal} fill={inkOn(dark, bright, light)} fillRule="evenodd" />
      </Svg>
      <View accessible={false} style={styles.bars}>
        <Svg width={50} height={height - 8} viewBox="0 0 62 30" preserveAspectRatio="none">
          <Path d={barsOf(title)} fill="#141210" />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  // What doesn't fit goes to a second row, out of sight.
  middle: {
    flex: 1,
    height,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-evenly',
    columnGap: space.md,
    overflow: 'hidden',
  },
  rating: { flexDirection: 'row', gap: 5 },
  badge: { width: 18, height, alignItems: 'center', justifyContent: 'center' },
  letter: { lineHeight: 22 },
  tiny: { fontSize: 10, lineHeight: 12 },
  bars: {
    backgroundColor: '#ffffff',
    paddingVertical: 3,
    paddingHorizontal: 5,
    borderWidth,
    borderColor: '#141210',
  },
});
