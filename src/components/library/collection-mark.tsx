/** The emoji of a collection. */

import { View } from 'react-native';

import { collectionOf, type LibraryFilter } from '@/domain/games/library';
import { useCollections } from '@/state/records';
import { borderWidth, useTheme } from '@/theme';

import { PixelEmoji } from '@/components/ui/pixel-emoji';
import { filterMark, statusTagSize } from './status-tag';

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

/** The mark for each line in a list of filters: a collection has its emoji. */
export function useFilterMark() {
  const collections = useCollections();
  return function markFor(filter: LibraryFilter) {
    const id = collectionOf(filter);
    if (id === null) return filterMark(filter);
    return <CollectionMark emoji={collections?.find((one) => one.id === id)?.emoji ?? null} size={20} />;
  };
}
