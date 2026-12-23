import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/game';
import { addressOf } from '@/domain/link';
import { toSections } from '@/domain/sections';
import { tabs } from '@/domain/tabs';
import { useLinks, useSections } from '@/state/journal-provider';
import { space } from '@/theme';

import { Button } from './button';
import { useGameTabs } from './game-tabs';
import { useBrowser, writeLink } from './links';
import { StatusButton } from './status-menu';
import { openTab } from './world-links';

/** The status and the quickest ways into a game, without scrolling. Parts the player hid stay out.
 * `withTabs` adds a way to each tab with something in it, for pages that don't show the tabs. */
export function Shortcuts({ game, withTabs }: { game: Game; withTabs?: boolean }) {
  const { id } = game;
  const shown = useGameTabs(game);
  const links = useLinks(id);
  const shared = useSections();
  const browser = useBrowser();
  if (!links || !shared || !shown) return null;

  const arrangement = game.sections === null ? shared : toSections(game.sections);
  const hidesLinks = arrangement.some((part) => part.id === 'links' && !part.shown);
  const wiki = links.find(({ isMain, hidden }) => isMain && !hidden.includes('url'));
  const buttons: [string, ReactNode][] = [
    ...(withTabs ? shown.ids : [])
      // The buttons above it open the journal already.
      .filter((tab) => tab !== 'journal' && shown.counts[tab])
      .map((tab): [string, ReactNode] => [
        tab,
        <Button
          key={tab}
          label={`${tabs[tab]} ${shown.counts[tab]}`}
          kind="quiet"
          small
          onPress={() => openTab(id, tab)}
        />,
      ]),
    [
      'links',
      <Button
        key="links"
        label={wiki ? 'Wiki' : 'Find wiki'}
        kind="quiet"
        small
        accessibilityHint={wiki ? 'Opens your main wiki in a browser' : undefined}
        onPress={() => (wiki ? browser.open(addressOf(wiki)) : writeLink({ id }))}
      />,
    ],
  ];
  return (
    <View style={styles.all}>
      {browser.problem}
      <View style={styles.row}>
        <View style={styles.button}>
          <StatusButton game={game} />
        </View>
        {buttons
          .filter(([part]) => part !== 'links' || !hidesLinks)
          .map(([part, button]) => (
            <View key={part} style={styles.button}>
              {button}
            </View>
          ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  button: { flexGrow: 1 },
});
