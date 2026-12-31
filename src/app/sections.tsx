/** Picks the boxes on a game's page. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { CheckRow } from '@/components/ui/check-row';
import { Chip, Chips } from '@/components/ui/chip';
import { LinkRow } from '@/components/ui/link-row';
import { MissingGame } from '@/components/ui/missing-game';
import { Panel } from '@/components/page/panel';
import { Screen } from '@/components/page/screen';
import { openLayout } from '@/components/journal/game-routes';
import { layoutOf } from '@/domain/games/layouts';
import { moveBy } from '@/domain/games/library';
import {
  applyView,
  fromSections,
  pageViews,
  placeSection,
  sections,
  toSections,
  viewOf,
  type PageView,
  type Section,
} from '@/domain/games/sections';
import { useJournal } from '@/state/journal-context';
import { useLayouts, useSections } from '@/state/preferences';
import { useGame } from '@/state/records';
import { space } from '@/theme';

/** What a game's page shows and in what order: for one game when it is given, otherwise for all. */
export default function SectionsScreen() {
  const { game: gameId = '' } = useLocalSearchParams<{ game?: string }>();
  const { games, settings } = useJournal();
  const shared = useSections();
  const layouts = useLayouts();
  const game = useGame(gameId);
  const [failed, setFailed] = useState(false);
  if (!shared || game === undefined) return <Screen />;
  if (gameId && !game) return <MissingGame />;

  // A game can have an order of its own. Without one it follows the order for every game.
  const own = game?.sections ?? null;
  const list = own === null ? shared : toSections(own);
  const view = viewOf(list);

  async function save(next: Section[] | null) {
    setFailed(false);
    try {
      if (game) await games.setSections(game.id, next && fromSections(next));
      else if (next) await settings.set('gameSections', fromSections(next));
    } catch {
      setFailed(true);
    }
  }

  const goBack = () => leavePage('/more');
  return (
    <Screen>
      <BackLink onPress={goBack} />
      <AppText variant="screenTitle">Arrange the page</AppText>
      <Panel main label={game ? game.title : 'Every game'}>
        {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
        <Chips accessibilityRole="radiogroup">
          {game && (
            <Chip
              role="radio"
              label="Same as every game"
              selected={own === null}
              onPress={() => void save(null)}
            />
          )}
          {!game &&
            (Object.keys(pageViews) as PageView[]).map((id) => (
              <Chip
                key={id}
                role="radio"
                label={pageViews[id].label}
                selected={view === id}
                onPress={() => void save(applyView(id))}
              />
            ))}
        </Chips>
        {game && layouts && (
          <LinkRow
            label="Layout"
            about="Sets up the boxes and tabs together"
            value={layoutOf(game, layouts.choices, shared)?.name ?? 'Your own'}
            onPress={() => openLayout(game.id)}
          />
        )}
        <View>
          {list.map((section, index) => {
            const name = sections[section.id];
            return (
              <View key={section.id} style={styles.row}>
                <View style={styles.name}>
                  {section.id === 'journal' ? (
                    // Everything written lands here, so it can move but always stays on the page.
                    <AppText style={styles.fixed}>{name}</AppText>
                  ) : (
                    <CheckRow
                      label={name}
                      about={section.waits ? 'Once there is something in it' : undefined}
                      checked={section.shown}
                      onPress={() => void save(placeSection(list, section.id, !section.shown))}
                    />
                  )}
                </View>
                <Button
                  label="▲"
                  kind="quiet"
                  small
                  disabled={index === 0}
                  accessibilityLabel={`Move ${name} up`}
                  onPress={() => void save(moveBy(list, section, -1))}
                />
                <Button
                  label="▼"
                  kind="quiet"
                  small
                  disabled={index === list.length - 1}
                  accessibilityLabel={`Move ${name} down`}
                  onPress={() => void save(moveBy(list, section, 1))}
                />
              </View>
            );
          })}
        </View>
        <AppText variant="small">
          A box without a tick is a line in More, at the end of the page. Nothing in it is lost. On the
          game&apos;s page you can also hold a box to move it.
        </AppText>
      </Panel>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  name: { flex: 1 },
  fixed: { paddingLeft: 24 + space.md },
});
