/** A manual or a guide in Focus Mode, with large arrows under it. */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { guidesOf, nameOfLink, type Link } from '@/domain/journal/link';
import { useLinks, useRevealed } from '@/state/records';
import { space } from '@/theme';

import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { SlidingText } from '@/components/ui/sliding-text';
import { openGuide, writeGuide } from '@/components/guides/guide-routes';
import { GuideView } from '@/components/guides/guide-view';
import { HiddenNotice } from '@/components/journal/spoilers';

import { LargeText } from './large-text';
import { TakesTaps, useIsResting } from './rest';

/** The guide itself. One that is hidden asks first. */
function OneGuide({ link: saved }: { link: Link }) {
  const isResting = useIsResting();
  const revealed = useRevealed('link', saved);
  const link = revealed.record;
  if (!link) return null;
  if (saved.hidden.length > 0 && !revealed.isOpen) {
    return (
      <View style={styles.words}>
        <HiddenNotice kind="link" record={saved} revealed={revealed} />
      </View>
    );
  }
  return (
    <TakesTaps>
      <GuideView key={`${link.id}/${link.url}`} link={link} keys={isResting ? 'arrows' : 'all'} />
    </TakesTaps>
  );
}

/** The Guide tab. It opens with the one that was read last. */
export function GuidePane({ gameId }: { gameId: string }) {
  const links = useLinks(gameId);
  const isResting = useIsResting();
  const [picked, setPicked] = useState<string | null>(null);
  const guides = links && guidesOf(links);
  // Reading one puts it first in the list, and that must not change which one is open.
  if (guides?.[0] && !guides.some(({ id }) => id === picked)) setPicked(guides[0].id);
  if (!guides) return null;
  const link = guides.find(({ id }) => id === picked) ?? guides[0];
  if (!link) {
    return (
      <View style={styles.words}>
        <LargeText most="usual" tone="onBackgroundMuted">
          A PDF, a website or a YouTube video to read while you play.
        </LargeText>
        <Button label="+ Guide" kind="quiet" onPress={() => writeGuide({ id: gameId, kind: 'guide' })} />
      </View>
    );
  }
  return (
    <View style={styles.fill}>
      {!isResting && (
        <View style={styles.bar}>
          {guides.length > 1 ? (
            <Dropdown
              label="Guide"
              options={guides.map((one) => ({ id: one.id, label: nameOfLink(one) }))}
              value={link.id}
              onChange={setPicked}
            />
          ) : (
            <SlidingText variant="small" bold tone="onBackground" style={styles.fill}>
              {nameOfLink(link)}
            </SlidingText>
          )}
          <Button
            label="Full page"
            kind="quiet"
            small
            accessibilityHint="Opens it with everything else, such as finding a word"
            onPress={() => openGuide(gameId, link.id)}
          />
        </View>
      )}
      <OneGuide key={link.id} link={link} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  words: { padding: space.md, gap: space.md },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm },
});
