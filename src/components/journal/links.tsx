/** The links of a game, a person or a place. */

import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  addressOf,
  describeStart,
  linkKinds,
  nameOfLink,
  searchFor,
  siteOf,
  isGuide,
  type Link,
  type LinkKind,
  type LinkOwner,
} from '@/domain/journal/link';
import type { Game } from '@/domain/games/game';
import { sections } from '@/domain/games/sections';
import { describePlace } from '@/domain/journal/reading-place';
import { linesOf } from '@/domain/journal/controls';
import { useControls, useLinks } from '@/state/records';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { openGuide } from '@/components/guides/ways';
import { useHold } from '@/components/page/box-context';
import { Button } from '@/components/ui/button';
import { writeControls } from '@/components/session/controls-box';
import { Panel } from '@/components/page/panel';
import { buttonRow } from '@/components/session/session-button';

/** Only the ids that matter, for the address of the link page. */
export type LinkParams = {
  id: string;
  link?: string;
  person?: string;
  place?: string;
  entry?: string;
  /** What a new one starts as. */
  kind?: LinkKind;
};

const writeLink = (params: LinkParams) => router.push({ pathname: '/game/[id]/link', params });

/** Opens web pages over the app, so closing one comes back to the same spot. */
function useBrowser() {
  const [failed, setFailed] = useState(false);
  const open = (address: string) => {
    setFailed(false);
    openBrowserAsync(address).catch(() => setFailed(true));
  };
  return {
    open,
    problem: failed && (
      <AppText variant="small" tone="danger" accessibilityLiveRegion="polite">
        That page didn&apos;t open. Try again.
      </AppText>
    ),
  };
}

/** One link. A tap opens it and a hold changes it. */
function LinkLine({ link, onOpen }: { link: Link; onOpen: (address: string) => void }) {
  const name = nameOfLink(link);
  const edit = () => writeLink({ id: link.gameId, link: link.id });
  const isHidden = link.hidden.includes('url');
  const hold = useHold();
  const about = [
    link.isMain ? 'Main wiki' : linkKinds[link.kind],
    isHidden ? 'hidden' : link.label && siteOf(link.url),
    link.language,
    describePlace(link.place) ?? (link.start && `from ${describeStart(link.start)}`),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.line}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${name}, ${about}`}
        accessibilityHint={
          isHidden
            ? 'Asks before showing it'
            : isGuide(link)
              ? 'Opens it where you stopped'
              : 'Opens the page in a browser'
        }
        onPress={
          isHidden ? edit : () => (isGuide(link) ? openGuide(link.gameId, link.id) : onOpen(addressOf(link)))
        }
        onLongPress={hold}
        style={({ pressed }) => [styles.words, pressed && styles.pressed]}>
        <AppText bold={link.isMain} numberOfLines={2}>
          {name}
        </AppText>
        <AppText variant="small" numberOfLines={2}>
          {about}
        </AppText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Edit ${name}`}
        onPress={edit}
        style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
        <AppText variant="control">...</AppText>
      </Pressable>
    </View>
  );
}

/** The wikis, saved pages and videos about the whole game. Manuals and guides have a box of their own. */
export function GameLinks({ gameId }: { gameId: string }) {
  const every = useLinks(gameId);
  const controls = useControls(gameId);
  const browser = useBrowser();
  if (!every || controls === undefined) return null;
  const links = every.filter((link) => !link.personId && !link.placeId && !link.entryId && !isGuide(link));
  return (
    <Panel
      label={sections.links}
      note={links.length > 0 ? String(links.length) : undefined}
      menu={[{ label: '+ Link', onPress: () => writeLink({ id: gameId }) }]}>
      {browser.problem}
      {links.length > 0 && (
        <View>
          {links.map((link) => (
            <LinkLine key={link.id} link={link} onOpen={browser.open} />
          ))}
        </View>
      )}
      <View style={buttonRow}>
        <View style={styles.half}>
          <Button label="+ Link" kind="quiet" onPress={() => writeLink({ id: gameId })} />
        </View>
        {/* Once something is written, Controls has a box of its own. */}
        {linesOf(controls).length === 0 && (
          <View style={styles.half}>
            <Button label="+ Controls" kind="quiet" onPress={() => writeControls(gameId)} />
          </View>
        )}
      </View>
    </Panel>
  );
}

/** Opens the player's wiki, or looks for one. */
export function WikiButton({ gameId }: { gameId: string }) {
  const links = useLinks(gameId);
  const browser = useBrowser();
  if (!links) return null;
  const wiki = links.find(({ isMain, hidden }) => isMain && !hidden.includes('url'));
  return (
    <>
      {browser.problem}
      <Button
        label={wiki ? 'Wiki' : 'Find wiki'}
        kind="quiet"
        small
        accessibilityHint={wiki ? 'Opens your main wiki in a browser' : undefined}
        onPress={() => (wiki ? browser.open(addressOf(wiki)) : writeLink({ id: gameId }))}
      />
    </>
  );
}

type AboutProps = {
  game: Pick<Game, 'id' | 'title'>;
  owner: LinkOwner;
  /** What to look up, such as a character's real name. Without one there is no search. */
  name?: string;
};

/** Looks one name up in the player's wiki, and keeps the pages they liked. */
export function LinksAbout({ game, owner, name }: AboutProps) {
  const links = useLinks(game.id);
  const browser = useBrowser();
  if (!links) return null;
  const { personId, placeId, entryId } = owner;
  const about = links.filter(
    (link) => link.personId === personId && link.placeId === placeId && link.entryId === entryId,
  );
  const wiki = links.find(({ isMain, hidden }) => isMain && !hidden.includes('url'));
  return (
    <Panel label={name ? 'Look it up' : 'Links'}>
      {browser.problem}
      {about.length > 0 && (
        <View>
          {about.map((link) => (
            <LinkLine key={link.id} link={link} onOpen={browser.open} />
          ))}
        </View>
      )}
      {name && (
        <>
          <Button
            label={wiki ? 'Search the wiki' : 'Search the web'}
            kind="quiet"
            accessibilityLabel={`Search ${wiki ? nameOfLink(wiki) : 'the web'} for ${name}`}
            onPress={() => browser.open(searchFor(name, game.title, wiki?.url ?? null))}
          />
          <AppText variant="small">A search shows what the page says, spoilers included.</AppText>
        </>
      )}
      <Button
        label="+ Link"
        kind="quiet"
        onPress={() =>
          writeLink({
            id: game.id,
            person: personId ?? undefined,
            place: placeId ?? undefined,
            entry: entryId ?? undefined,
          })
        }
      />
    </Panel>
  );
}

const styles = StyleSheet.create({
  half: { flexGrow: 1 },
  line: { minHeight: 48, flexDirection: 'row', alignItems: 'center' },
  words: { flex: 1, minHeight: 48, justifyContent: 'center' },
  more: {
    width: 48,
    minHeight: 48,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: space.xs,
  },
  pressed: { opacity: 0.6 },
});
