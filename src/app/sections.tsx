import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { mainTabs } from '@/config/main-tabs';
import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { CheckRow } from '@/components/check-row';
import { Chip, Chips } from '@/components/chip';
import { Panel } from '@/components/panel';
import { Screen } from '@/components/screen';
import { moveBy } from '@/domain/library';
import {
  applyView,
  fromSections,
  pageViews,
  sections,
  toSections,
  viewOf,
  type PageView,
  type Section,
} from '@/domain/sections';
import { useGame, useJournal, useSections } from '@/state/journal-provider';
import { space } from '@/theme';

/** What a game's page shows and in what order: for one game when it is given, otherwise for all. */
export default function SectionsScreen() {
  const { game: gameId = '' } = useLocalSearchParams<{ game?: string }>();
  const { games, settings } = useJournal();
  const shared = useSections();
  const game = useGame(gameId);
  const [failed, setFailed] = useState(false);
  if (!shared || game === undefined) return <Screen />;
  if (gameId && !game) {
    return (
      <Screen>
        <AppText variant="screenTitle">This game isn&apos;t in your library</AppText>
        <Button label={`Go to ${mainTabs.index}`} onPress={() => router.dismissTo('/')} />
      </Screen>
    );
  }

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

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/more'));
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
          {(Object.keys(pageViews) as PageView[]).map((id) => (
            <Chip
              key={id}
              role="radio"
              label={pageViews[id].label}
              selected={view === id && (!game || own !== null)}
              onPress={() => void save(applyView(list, id))}
            />
          ))}
        </Chips>
        <View>
          {list.map((section, index) => {
            const name = sections[section.id];
            return (
              <View key={section.id} style={styles.row}>
                <View style={styles.name}>
                  {section.id === 'journal' ? (
                    // Everything written lands here, so it can move but not hide.
                    <AppText style={styles.fixed}>{name}</AppText>
                  ) : (
                    <CheckRow
                      label={name}
                      checked={section.shown}
                      onPress={() =>
                        void save(list.map((old) => (old === section ? { ...old, shown: !old.shown } : old)))
                      }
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
          Hiding a part keeps everything in it. The game page has a button that shows what is hidden.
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
