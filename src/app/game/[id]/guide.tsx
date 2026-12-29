/** A manual or a guide on the whole page. */

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { GuideView } from '@/components/guides/guide-view';
import { useOutside } from '@/components/guides/outside';
import { writeGuide } from '@/components/guides/ways';
import { HiddenNotice } from '@/components/journal/hidden';
import { Menu } from '@/components/ui/menu';
import { Screen } from '@/components/page/screen';
import { SlidingText } from '@/components/ui/sliding-text';
import { backTo, openTab } from '@/components/journal/world-links';
import { mediumOf, nameOfLink } from '@/domain/journal/link';
import { useLinks, useRevealed } from '@/state/records';
import { borderWidth, space, useTheme } from '@/theme';

export default function GuideScreen() {
  const { id, link: linkId } = useLocalSearchParams<{ id: string; link: string }>();
  const { colors } = useTheme();
  const links = useLinks(id);
  const saved = links?.find((item) => item.id === linkId);
  const revealed = useRevealed('link', saved);
  const { open, failed } = useOutside();
  const [showsMenu, setShowsMenu] = useState(false);
  /** Goes up to open it anew, from the beginning. */
  const [turn, setTurn] = useState(0);
  const back = () => backTo(() => openTab(id, 'journal'));
  const link = saved && saved.hidden.length > 0 ? revealed.record : saved;
  if (!links || (saved && !link)) return <Screen />;
  if (!saved || !link || (saved.hidden.length > 0 && !revealed.isOpen)) {
    return (
      <Screen>
        <BackLink onPress={back} />
        <AppText variant="screenTitle">{saved ? 'Hidden guide' : 'This guide isn’t in your journal'}</AppText>
        {saved && <HiddenNotice kind="link" record={saved} revealed={revealed} />}
      </Screen>
    );
  }
  const name = nameOfLink(link);
  const outside = { pdf: 'Share the PDF', site: 'Open in browser', video: 'Open in YouTube' };
  const header = (
    <>
      <View style={[styles.bar, { borderColor: colors.line }]}>
        <BackLink onPress={back} />
        <SlidingText variant="small" bold tone="onBackground" style={styles.name}>
          {name}
        </SlidingText>
        <Button
          label="..."
          kind="quiet"
          small
          accessibilityLabel={`More for ${name}`}
          onPress={() => setShowsMenu(true)}
        />
      </View>
      {failed && (
        <AppText variant="small" tone="danger" accessibilityLiveRegion="polite">
          That didn&apos;t open. Try again.
        </AppText>
      )}
    </>
  );
  return (
    <>
      <GuideView key={`${link.id}/${turn}`} link={link} startsOver={turn > 0} header={header} />
      {showsMenu && (
        <Menu
          title={name}
          items={[
            { label: outside[mediumOf(link.url)], onPress: () => open(link) },
            { label: 'Start over', onPress: () => setTurn(turn + 1) },
            { label: 'Edit', onPress: () => writeGuide({ id, link: link.id }) },
          ]}
          onClose={() => setShowsMenu(false)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderBottomWidth: borderWidth,
  },
  name: { flex: 1 },
});
