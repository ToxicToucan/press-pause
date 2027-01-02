/**
 * The pages of a PDF, under each other. On the whole page the controls are above and below it, all on the
 * right where there is room beside it, or gone until a tap when a large screen is held upright.
 */

import { Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { thisDevice } from '@/config/desktop';
import { findPdf } from '@/state/files/guide-files';
import { useScreenReader } from '@/state/screen-reader';
import { space, useTheme } from '@/theme';
import { readingRoomFor, usePageSize, useScreenInsets } from '@/theme/layout';

import type { GuideViewProps } from './guide-view';
import { NoGuide } from './no-guide';
import { canFind, Pages, type PagesAsk } from './pdf-pages';
import { PdfFinder, PdfTools } from './pdf-tools';
import { TurnKeys } from './turn-keys';
import { ReadingFrame } from './reading-frame';

const gone = `This PDF isn’t on this ${thisDevice}. Edit it and pick the file again. Your place is kept.`;
/** Only drawn where the app has it. */
const ShownPages = Pages!;

/** How long the controls show at first where they go away, so the player knows of them. */
const showsMs = 2500;
const panelWidth = 264;

/** Whether the controls show. Where they can go, a tap anywhere brings them back, and VoiceOver keeps them. */
function useControls(canGo: boolean) {
  const [shows, setShows] = useState(true);
  const stays = useScreenReader();
  useEffect(() => {
    if (!canGo) return;
    const timer = setTimeout(() => setShows(false), showsMs);
    return () => clearTimeout(timer);
  }, [canGo]);
  return { shows: shows || stays || !canGo, turn: () => setShows(!shows) };
}

/**
 * A PDF that is kept with the app. It first looks whether the file is here, because a journal can come from
 * another device without its files.
 */
export function PdfView({ link, onPlace, onOutside, header, keys }: GuideViewProps) {
  const [file, setFile] = useState<string | null>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let isGone = false;
    findPdf(link.url).then(
      (found) => isGone || setFile(found),
      () => isGone || setFile(null),
    );
    return () => {
      isGone = true;
    };
  }, [link.url]);
  if (Pages && file && !failed) {
    return (
      <PdfPages
        file={file}
        link={link}
        onPlace={onPlace}
        header={header}
        keys={keys}
        onFail={() => setFailed(true)}
      />
    );
  }
  return (
    <ReadingFrame header={header}>
      {file === null && <NoGuide words={gone} />}
      {file && (
        <NoGuide
          words={failed ? 'This PDF can’t be opened here.' : 'This version of the app can’t show PDFs.'}
          label="Open in another app"
          onOutside={onOutside}
        />
      )}
    </ReadingFrame>
  );
}

type PagesProps = Pick<GuideViewProps, 'link' | 'onPlace' | 'header' | 'keys'> & {
  file: string;
  onFail: () => void;
};

/**
 * The pages of the PDF with the tools around them. Where those go depends on the room: beside the pages,
 * above them, or over them while a small screen is all page.
 */
function PdfPages({ file, link, header, keys, onPlace, onFail }: PagesProps) {
  const { colors } = useTheme();
  const insets = useScreenInsets();
  const room = readingRoomFor(usePageSize());
  // Only where it begins. What is saved later must not move the page under the player.
  const [start] = useState(() => (link.place?.in === 'pdf' ? link.place : { page: 1, within: 0 }));
  const [at, setAt] = useState<{ page: number; of: number } | null>(null);
  const [finds, setFinds] = useState(false);
  const [found, setFound] = useState<{ at: number; of: number } | null>(null);
  const pages = useRef<PagesAsk>(null);
  const isWhole = header !== undefined;
  const isAlone = isWhole && room === 'alone';
  const isBeside = isWhole && room === 'beside';
  const { shows, turn } = useControls(isAlone && !finds);
  const tell = (work: (pages: PagesAsk) => Promise<void>) =>
    void (pages.current && work(pages.current).catch(() => undefined));
  const find = (words: string) => tell((pdf) => pdf.find(words));

  const tools = at && (
    <PdfTools
      at={at}
      onGo={(page) => tell((pdf) => pdf.go(page))}
      onZoom={(isIn) => tell((pdf) => pdf.zoom(isIn))}
      onFind={canFind && isWhole && !finds ? () => setFinds(true) : undefined}
    />
  );
  const bottom = keys ? (
    <TurnKeys alone={keys === 'arrows'} onTurn={(isDown) => tell((pdf) => pdf.turn(isDown))}>
      {tools}
    </TurnKeys>
  ) : (
    tools
  );
  const finder = finds && (
    <PdfFinder
      found={found}
      onFind={find}
      onStep={(isOn) => tell((pdf) => pdf.step(isOn))}
      onClose={() => {
        setFinds(false);
        setFound(null);
        find('');
      }}
    />
  );
  const sheet = { backgroundColor: colors.background };
  const [left, right] = [{ paddingLeft: insets.left }, { paddingRight: insets.right }];
  const over = isAlone && styles.over;
  // The pages stay in the same spot of the tree in every layout, so opening the phone never loads them again.
  return (
    <View style={[styles.fill, isBeside && styles.beside, isWhole && sheet]}>
      {isAlone && <Stack.Screen options={{ statusBarHidden: !shows }} />}
      <View
        key="top"
        style={[
          isAlone && styles.top,
          over,
          sheet,
          !isBeside && isWhole && left,
          !isBeside && isWhole && right,
        ]}>
        {isWhole && !isBeside && shows && (
          <View style={{ paddingTop: insets.top }}>
            {header}
            {finder}
          </View>
        )}
      </View>
      <View key="pages" style={[styles.fill, isBeside && left, isWhole && room === 'phone' && [left, right]]}>
        <ShownPages
          ref={pages}
          file={file}
          startPage={start.page}
          startWithin={start.within ?? 0}
          onPlace={({ page, within, of }) => {
            setAt((now) => (now?.page === page && now.of === of ? now : { page, of }));
            onPlace({ in: 'pdf', page, of, within });
          }}
          onFind={setFound}
          onTouch={() => isAlone && turn()}
          onFail={onFail}
          style={styles.fill}
        />
      </View>
      {isBeside ? (
        <View
          key="side"
          style={[
            sheet,
            right,
            { width: panelWidth + insets.right, paddingTop: insets.top, paddingBottom: insets.bottom },
          ]}>
          {header}
          {finder}
          <View style={styles.tools}>{tools}</View>
        </View>
      ) : (
        shows && (
          <View
            key="bottom"
            style={[
              styles.tools,
              sheet,
              isAlone && styles.bottom,
              over,
              isWhole && [left, right, { paddingBottom: insets.bottom + space.sm }],
            ]}>
            {bottom}
          </View>
        )
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  fill: { flex: 1 },
  beside: { flexDirection: 'row' },
  over: { position: 'absolute', left: 0, right: 0, zIndex: 1 },
  top: { top: 0 },
  bottom: { bottom: 0 },
  tools: { padding: space.sm },
});
