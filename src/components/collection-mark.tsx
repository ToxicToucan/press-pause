import { View } from 'react-native';

import { borderWidth, useTheme } from '@/theme';

import { PixelEmoji } from './pixel-emoji';
import { statusTagSize } from './status-tag';

/** For a collection without an emoji of its own. */
export const plainCollection = '🎮';

/** The player's emoji for a collection, in a frame like the play states have. Its name is always beside it. */
export function CollectionMark({ emoji, size = statusTagSize }: { emoji: string | null; size?: number }) {
  const { colors, dark } = useTheme();
  return (
    <View
      accessible={false}
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth,
        borderColor: colors.line,
        backgroundColor: colors.surface,
      }}>
      <PixelEmoji
        emoji={emoji ?? plainCollection}
        color={dark ? colors.mainTitle : colors.accent}
        size={16}
      />
    </View>
  );
}
