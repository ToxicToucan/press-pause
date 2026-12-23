import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/game';
import type { TabId } from '@/domain/tabs';

import { useHold } from './box-context';
import { useGameTabs } from './game-tabs';
import { PixelEmoji } from './pixel-emoji';
import { ActionBox, tabGap } from './tab-box';
import { openTab } from './world-links';

/** A way to each tab of a game with something in it, drawn like the tabs, for pages that don't show them. */
export function Shortcuts({ game }: { game: Game }) {
  const hold = useHold();
  const tabs = useGameTabs(game)?.all.filter(({ id, count }) => id !== 'journal' && count > 0);
  if (!tabs?.length) return null;
  return (
    <View style={styles.row}>
      {tabs.map(({ id, label, count, emoji }) => (
        <View key={id} style={styles.shortcut}>
          <ActionBox
            icon={emoji ? (color) => <PixelEmoji emoji={emoji} color={color} /> : (id as TabId)}
            label={label}
            accessibilityLabel={`${label}, ${count}`}
            fixed
            onPress={() => openTab(game.id, id)}
            onLongPress={hold}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: tabGap },
  shortcut: { flexGrow: 1, minWidth: 44, maxWidth: 110 },
});
