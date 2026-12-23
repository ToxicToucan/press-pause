import { View } from 'react-native';

import type { Game } from '@/domain/game';

import { Button } from './button';
import { useGameTabs } from './game-tabs';
import { buttonRow } from './session-button';
import { openTab } from './world-links';

/** A way to each tab of a game with something in it, for pages that don't show the tabs. */
export function Shortcuts({ game }: { game: Game }) {
  const tabs = useGameTabs(game)?.all.filter(({ id, count }) => id !== 'journal' && count > 0);
  if (!tabs?.length) return null;
  return (
    <View style={buttonRow}>
      {tabs.map(({ id, label, count }) => (
        <View key={id} style={{ flexGrow: 1 }}>
          <Button label={`${label} ${count}`} kind="quiet" small onPress={() => openTab(game.id, id)} />
        </View>
      ))}
    </View>
  );
}
