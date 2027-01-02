/** A manual or a guide on the whole page. */

import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { BackLink } from '@/components/tabs/back-link';
import { Button } from '@/components/ui/button';
import { openNoteForm } from '@/components/guides/note-from-pdf';
import { GuideView } from '@/components/guides/guide-view';
import { useOpenOutside } from '@/components/guides/open-outside';
import { canReadSites, type SiteTools } from '@/components/guides/site-view';
import { notesDraft, openGuide, openGuideNotes, writeGuide } from '@/components/guides/guide-routes';
import { useUndo } from '@/components/ui/undo';
import { Problem, useSave } from '@/components/page/form-screen';
import { ValidationError } from '@/domain/basics/errors';
import type { GuideNotesDraft } from '@/components/guides/notes-from-guide';
import { useDraftKeeper } from '@/state/drafts';
import { canSaveSites, fetchPdf, saveSite } from '@/state/files/guide-files';
import { useJournal } from '@/state/journal-context';
import { HiddenNotice } from '@/components/journal/spoilers';
import { Menu } from '@/components/ui/menu';
import { Screen } from '@/components/page/screen';
import { SlidingText } from '@/components/ui/sliding-text';
import { openTab } from '@/components/journal/game-routes';
import { titleOfAddress } from '@/domain/files/pdf';
import { isToPage, mediumOf, nameOfLink, nameOfSaved } from '@/domain/journal/link';
import { useLinks, useRevealed } from '@/state/records';
import { borderWidth, space, useTheme } from '@/theme';

/** Opens a website, a PDF or a video inside the app, with a bar above it. */
export default function GuideScreen() {
  const { id, link: linkId } = useLocalSearchParams<{ id: string; link: string }>();
  const { colors } = useTheme();
  const links = useLinks(id);
  const saved = links?.find((item) => item.id === linkId);
  const revealed = useRevealed('link', saved);
  const { open, failed } = useOpenOutside();
  const [showsMenu, setShowsMenu] = useState(false);
  /** Goes up to open it anew, from the beginning. */
  const [turn, setTurn] = useState(0);
  const tools = useRef<SiteTools>(null);
  /** The PDF a website led to. */
  const [pdfThere, setPdfThere] = useState<string | null>(null);
  const { links: allLinks } = useJournal();
  const keeper = useDraftKeeper();
  const offerUndo = useUndo();
  const { problem, saving, run } = useSave('That didn’t work. Try again.');
  const back = () => leavePage(() => openTab(id, 'journal'));
  // A hidden guide first shows its harmless name, until the player asks to see it.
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
  /** The PDF is a guide of its own, so the website stays where it was. */
  const saveAsPdf = () =>
    run(async () => {
      const site = await tools.current?.ready('file');
      if (!site) return;
      const url = await saveSite(site.address, name);
      const { personId, placeId, entryId } = link;
      // The name of a hidden guide would show on the copy, which isn't hidden.
      const label = saved.hidden.length > 0 ? 'Saved guide' : nameOfSaved(name);
      const details = { ...link, url, label, start: null };
      const added = await allLinks.add(id, details, { personId, placeId, entryId }, false);
      offerUndo('Saved as a PDF. Open it', () => allLinks.remove(added), {
        open: () => openGuide(id, added),
      });
    });
  const makeNotes = () =>
    run(async () => {
      const key = notesDraft(id, link.id);
      // What was picked and not saved last time comes first.
      if (!(await keeper.get<GuideNotesDraft>(key, new AbortController().signal))) {
        const site = await tools.current?.ready('notes');
        if (!site) return;
        if (site.lines.length === 0) throw new ValidationError('No words were found on this page.');
        await keeper.keep(key, { address: site.address, lines: site.lines, choices: {}, areGoals: true });
      }
      openGuideNotes(id, link.id);
    });
  const keepPdf = (address: string) =>
    run(async () => {
      const url = await fetchPdf(address, new AbortController().signal, () => undefined);
      if (!url) return;
      const { personId, placeId, entryId } = link;
      const label = saved.hidden.length > 0 ? 'Saved guide' : titleOfAddress(address) || nameOfSaved(name);
      const details = { ...link, url, label, start: null };
      const added = await allLinks.add(id, details, { personId, placeId, entryId }, false);
      offerUndo('The PDF is in your guides. Open it', () => allLinks.remove(added), {
        open: () => openGuide(id, added),
      });
      setPdfThere(null);
    });
  const isSite = mediumOf(link.url) === 'site';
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
      {pdfThere && (
        <View style={styles.bar}>
          <AppText variant="small" style={styles.name}>
            This is a PDF. Kept as a guide, it opens without internet and remembers your page.
          </AppText>
          <Button
            label={saving ? 'Getting it...' : 'Keep it'}
            small
            disabled={saving}
            onPress={() => void keepPdf(pdfThere)}
          />
        </View>
      )}
      <Problem text={problem} />
      {failed && (
        <AppText variant="small" tone="danger" accessibilityLiveRegion="polite">
          That didn&apos;t open. Try again.
        </AppText>
      )}
    </>
  );
  return (
    <>
      <GuideView
        key={`${link.id}/${link.url}/${turn}`}
        link={link}
        startsOver={turn > 0}
        header={header}
        tools={tools}
        onPdf={setPdfThere}
        onNote={(made) => void openNoteForm(keeper, saved, made)}
      />
      {showsMenu && (
        <Menu
          title={name}
          items={[
            ...(isSite && canReadSites
              ? [{ label: 'Make notes and to-dos', onPress: () => void makeNotes() }]
              : []),
            ...(isSite && canSaveSites ? [{ label: 'Save as a PDF', onPress: () => void saveAsPdf() }] : []),
            { label: outside[mediumOf(link.url)], onPress: () => open(link) },
            ...(isToPage(link) ? [] : [{ label: 'Start over', onPress: () => setTurn(turn + 1) }]),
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
