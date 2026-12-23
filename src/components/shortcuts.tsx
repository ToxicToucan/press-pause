import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/game';
import { addressOf } from '@/domain/link';
import { toSections, type SectionId } from '@/domain/sections';
import { useEntries, useLinks, usePeople, usePlaces, useSections } from '@/state/journal-provider';
import { space } from '@/theme';

import { Button } from './button';
import { filledGroups, openFinds } from './find-list';
import { useBrowser, writeLink } from './links';
import { StatusButton } from './status-menu';
import { openPeople, openPlaces } from './world-links';

/** The status and the quickest ways into a game, without scrolling. Parts the player hid stay out. */
export function Shortcuts({ game }: { game: Game }) {
  const { id } = game;
  const places = usePlaces(id);
  const people = usePeople(id);
  const links = useLinks(id);
  const entries = useEntries(id);
  const shared = useSections();
  const browser = useBrowser();
  if (!places || !people || !links || !entries || !shared) return null;

  const arrangement = game.sections === null ? shared : toSections(game.sections);
  const shows = (part: SectionId) => arrangement.some(({ id: other, shown }) => other === part && shown);
  const wiki = links.find(({ isMain, hidden }) => isMain && !hidden.includes('url'));
  const withCount = (label: string, count: number) => (count > 0 ? `${label} ${count}` : label);
  const buttons: [SectionId, ReactNode][] = [
    [
      'places',
      <Button
        key="places"
        label={withCount('Places', places.length)}
        kind="quiet"
        small
        onPress={() => openPlaces(id)}
      />,
    ],
    [
      'people',
      <Button
        key="people"
        label={withCount('Characters', people.length)}
        kind="quiet"
        small
        onPress={() => openPeople(id)}
      />,
    ],
    ...filledGroups(entries).map(({ group, name, count }): [SectionId, ReactNode] => [
      'finds',
      <Button
        key={group}
        label={withCount(name, count)}
        kind="quiet"
        small
        onPress={() => openFinds(id, group)}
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
          .filter(([part]) => shows(part))
          .map(([part, button], index) => (
            <View key={`${part}-${index}`} style={styles.button}>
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
