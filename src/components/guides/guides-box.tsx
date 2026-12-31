/** The Guides box on a game's page: which kind, a window with the one being read, and the others under More. */

import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import {
  guidesOf,
  guideTypes,
  linkKinds,
  mediumOf,
  nameOfLink,
  siteOf,
  typeOfGuide,
  type GuideType,
  type Link,
} from '@/domain/journal/link';
import { pdfIn } from '@/domain/journal/link-address';
import { describePlace } from '@/domain/journal/reading-place';
import { useLinks } from '@/state/records';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { SlidingText } from '@/components/ui/sliding-text';
import { Panel } from '@/components/page/panel';
import { buttonRow } from '@/components/session/session-button';
import { useGuideCover } from './guide-cover';
import { GuideView } from './guide-view';
import { openGuide, writeGuide } from './guide-routes';

const windowHeight = 300;

/** What a guide is and where the player stopped in it. */
function aboutGuide(link: Link): string {
  if (link.hidden.includes('url')) return 'Hidden';
  const site = mediumOf(link.url) === 'site' && link.label ? siteOf(link.url) : null;
  const type = typeOfGuide(link);
  return [guideTypes[type], type === 'manual' && pdfIn(link.url) ? 'PDF' : site, describePlace(link.place)]
    .filter(Boolean)
    .join(' · ');
}

/**
 * One guide in a small window. Nothing loads before it is tapped, so the page of the game stays quick and no
 * website hears of it.
 */
function GuideWindow({ link }: { link: Link }) {
  const styles = useStyles(makeStyles);
  const [isLive, setIsLive] = useState(false);
  const cover = useGuideCover(link);
  const name = nameOfLink(link);
  const place = describePlace(link.place);
  const isHidden = link.hidden.includes('url');
  // A guide shows its cover first and only loads when it is tapped. A website in every open box would make
  // the page slow.
  const isVideo = !isHidden && mediumOf(link.url) === 'video';
  return (
    <View style={styles.window}>
      <View style={styles.cap}>
        <SlidingText variant="small" bold style={styles.name}>
          {name}
        </SlidingText>
        <Button
          label="..."
          kind="quiet"
          small
          accessibilityLabel={`Edit ${name}`}
          onPress={() => writeGuide({ id: link.gameId, link: link.id })}
        />
        <Button
          label="Full page"
          kind="quiet"
          small
          accessibilityLabel={`Full page, ${name}`}
          onPress={() => {
            // The page goes on from here, so this one lets go of its place first.
            setIsLive(false);
            openGuide(link.gameId, link.id);
          }}
        />
      </View>
      <View style={styles.view}>
        {isLive && !isHidden ? (
          <GuideView key={`${link.id}/${link.url}`} link={link} />
        ) : (
          <View style={styles.still}>
            {cover && <Image source={{ uri: cover }} resizeMode="contain" style={styles.cover} />}
            <View style={styles.words}>
              <AppText variant="small" style={styles.middle} numberOfLines={3}>
                {aboutGuide(link)}
              </AppText>
              <Button
                label={
                  isHidden
                    ? 'Show'
                    : isVideo
                      ? place
                        ? 'Keep watching'
                        : 'Watch'
                      : place
                        ? 'Keep reading'
                        : 'Read'
                }
                accessibilityHint="Opens it in this box"
                onPress={() => (isHidden ? openGuide(link.gameId, link.id) : setIsLive(true))}
              />
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

/** The manuals and guides about the whole game. */
export function GuidesBox({ gameId }: { gameId: string }) {
  const styles = useStyles(makeStyles);
  const links = useLinks(gameId);
  const [type, setType] = useState<GuideType | 'all'>('all');
  const [picked, setPicked] = useState<string | null>(null);
  const [showsMore, setShowsMore] = useState(false);
  if (!links) return null;
  // Only the kinds the player has can be picked.
  const guides = guidesOf(links);
  const count = (one: GuideType) => guides.filter((link) => typeOfGuide(link) === one).length;
  const types = (Object.keys(guideTypes) as GuideType[]).filter(count);
  // The last one of a kind can be deleted while that kind is picked.
  const kind = type !== 'all' && types.includes(type) ? type : 'all';
  const some = guides.filter((link) => kind === 'all' || typeOfGuide(link) === kind);
  const now = some.find(({ id }) => id === picked) ?? some[0];
  const others = some.filter((link) => link !== now);
  const add = (asKind: 'manual' | 'guide') => () => writeGuide({ id: gameId, kind: asKind });
  return (
    <Panel
      label="Guides"
      note={guides.length > 0 ? String(guides.length) : undefined}
      menu={[
        { label: '+ Manual', onPress: add('manual') },
        { label: '+ Guide', onPress: add('guide') },
      ]}>
      {!now && (
        <AppText tone="textMuted">A PDF, a website or a YouTube video. Each opens where you stopped.</AppText>
      )}
      {guides.length > 1 && (
        <Dropdown
          label="Show"
          counts="guide"
          options={[
            { id: 'all', label: 'All guides', count: guides.length },
            ...types.map((id) => ({ id, label: guideTypes[id], count: count(id) })),
          ]}
          value={kind}
          onChange={(next) => {
            setType(next);
            setShowsMore(false);
          }}
        />
      )}
      {now && <GuideWindow key={now.id} link={now} />}
      {others.length > 0 && (
        <>
          <Button
            label={showsMore ? 'Show less' : `More (${others.length})`}
            kind="quiet"
            accessibilityHint="The other guides you added"
            accessibilityState={{ expanded: showsMore }}
            onPress={() => setShowsMore(!showsMore)}
          />
          {showsMore && (
            <View>
              {others.map((link) => (
                <Pressable
                  key={link.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${nameOfLink(link)}, ${aboutGuide(link)}`}
                  accessibilityHint="Puts it in the window above"
                  onPress={() => {
                    setPicked(link.id);
                    setShowsMore(false);
                  }}
                  style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
                  <AppText numberOfLines={2}>{nameOfLink(link)}</AppText>
                  <AppText variant="small" numberOfLines={2}>
                    {aboutGuide(link)}
                  </AppText>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
      <View style={buttonRow}>
        {(['manual', 'guide'] as const).map((one) => (
          <View key={one} style={styles.half}>
            <Button label={`+ ${linkKinds[one]}`} kind="quiet" onPress={add(one)} />
          </View>
        ))}
      </View>
    </Panel>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    half: { flexGrow: 1 },
    window: { borderWidth, borderColor: colors.line, backgroundColor: colors.background },
    cap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      padding: space.xs,
      paddingLeft: space.sm,
      borderBottomWidth: borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.header,
    },
    name: { flex: 1 },
    view: { height: windowHeight },
    still: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
    cover: { flex: 1, height: '100%' },
    words: { flex: 1, gap: space.md, alignItems: 'center' },
    middle: { textAlign: 'center' },
    line: { minHeight: 48, justifyContent: 'center', paddingVertical: space.xs },
    pressed: { opacity: 0.6 },
  });
