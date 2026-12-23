import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/game';
import type { TabId } from '@/domain/tabs';

import { smallKeyDepth, useTheme } from '@/theme';

import { useHold } from './box-context';
import { useGameTabs } from './game-tabs';
import { PixelEmoji } from './pixel-emoji';
import { ActionBox, tabGap } from './tab-box';
import { openTab } from './world-links';

/** A way to each tab of a game with something in it, drawn like the tabs, for pages that don't show them. */
export function Shortcuts({ game }: { game: Game }) {
  const hold = useHold();
  // Each box keeps clear of the shadow of the one beside it.
  const gap = tabGap + (useTheme().keys ? smallKeyDepth : 0);
  const tabs = useGameTabs(game)?.all.filter(({ id, count }) => id !== 'journal' && count > 0);
  if (!tabs?.length) return null;
  // Even rows, so one box never ends up alone under a full one.
  const inRow = tabs.length > 4 ? Math.min(4, Math.ceil(tabs.length / 2)) : tabs.length;
  const rows = Array.from({ length: Math.ceil(tabs.length / inRow) }, (_, row) =>
    tabs.slice(row * inRow, (row + 1) * inRow),
  );
  return (
    <View style={{ gap }}>
      {rows.map((row, index) => (
        <View key={index} style={[styles.row, { gap }]}>
          {row.map(({ id, label, count, emoji }) => (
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
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  shortcut: { flexGrow: 1, flexShrink: 1, minWidth: 44 },
});
