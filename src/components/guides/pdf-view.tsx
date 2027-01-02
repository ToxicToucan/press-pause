/**
 * The pages of a PDF, under each other. On the whole page the controls are above and below it, all on the
 * right where there is room beside it, or gone until a tap when a large screen is held upright.
 */

import { Stack } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSave } from '@/components/page/form-screen';
import { AppText } from '@/components/ui/app-text';
import { thisDevice } from '@/config/desktop';
import type { PdfPlace } from '@/domain/journal/reading-place';
import { findPdf } from '@/state/files/guide-files';
import { canReadPdfs, openWords } from '@/state/files/pdf-words';
import { useScreenReader } from '@/state/screen-reader';
import { space, useTheme } from '@/theme';
import { readingRoomFor, usePageSize, useScreenInsets } from '@/theme/layout';

import type { GuideViewProps } from './guide-view';
import { NoGuide } from './no-guide';
import { ColumnTools, DrawBox, MarkTools, VoiceTools } from './pdf-modes';
import { canFind, Pages, type PagesAsk, type PageSpot } from './pdf-pages';
import { PdfFinder, PdfTools } from './pdf-tools';
import { TurnKeys } from './turn-keys';
import { ReadingFrame } from './reading-frame';
import { useListening } from './use-listening';
import { useMarks } from './use-marks';

const gone = `This PDF isn’t on this ${thisDevice}. Edit it and pick the file again. Your place is kept.`;
/** Only drawn where the app has it. */
const ShownPages = Pages!;

/** How long the controls show at first where they go away, so the player knows of them. */
const showsMs = 2500;
const panelWidth = 264;
const firstPage: PdfPlace = { in: 'pdf', page: 1, of: 1, within: 0 };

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
export function PdfView({ link, onPlace, onOutside, header, onNote, keys }: GuideViewProps) {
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
        onNote={onNote}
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

type PagesProps = Pick<GuideViewProps, 'link' | 'onPlace' | 'header' | 'onNote' | 'keys'> & {
  file: string;
  onFail: () => void;
};

/**
 * The pages of the PDF with the tools around them. Where those go depends on the room: beside the pages,
 * above them, or over them while a small screen is all page.
 */
function PdfPages({ file, link, header, keys, onPlace, onNote, onFail }: PagesProps) {
  const { colors } = useTheme();
  const insets = useScreenInsets();
  // Only where it begins. What is saved later must not move the page under the player.
  const [start] = useState(() => (link.place?.in === 'pdf' ? link.place : firstPage));
  const [at, setAt] = useState<{ page: number; of: number } | null>(null);
  const [finds, setFinds] = useState(false);
  const [found, setFound] = useState<{ at: number; of: number } | null>(null);
  const pages = useRef<PagesAsk>(null);
  const place = useRef<PdfPlace | null>(null);
  const isWhole = header !== undefined;
  const measured = readingRoomFor(usePageSize());
  // Two pages are as wide as an open iPhone Duo, so they get all of it, and the controls come with a tap.
  const canSpread = isWhole && canReadPdfs && (measured === 'beside' || start.isSpread === true);
  const [wantsSpread, setWantsSpread] = useState(start.isSpread ?? false);
  const isSpread = canSpread && wantsSpread;
  const room = isSpread ? 'alone' : measured;
  const isAlone = isWhole && room === 'alone';
  const isBeside = isWhole && room === 'beside';
  // Only on the whole page, and only where the app can read the words.
  const words = useMemo(() => (isWhole && canReadPdfs ? openWords(file) : null), [file, isWhole]);
  useEffect(() => () => words?.close(), [words]);
  const tell = (work: (pages: PagesAsk) => Promise<void>) =>
    void (pages.current && work(pages.current).catch(() => undefined));
  const marks = useMarks(words);
  const listening = useListening(words, at?.of ?? 0, (page, box) => tell((pdf) => pdf.show(page, box)));
  const { choosing } = listening;
  const { problem, saving, run } = useSave('That didn’t work. Try again.');
  const { shows, turn } = useControls(isAlone && !finds && !marks.isOn && !choosing);
  const find = (words: string) => tell((pdf) => pdf.find(words));

  /** What a tap on the pages does depends on what the player is doing. */
  const touch = (spot: PageSpot) => {
    if (marks.isOn) return void marks.touch(spot).catch(() => undefined);
    if (choosing) return choosing.touch(spot);
    if (listening.isOn && listening.touch(spot)) return;
    if (isAlone) turn();
  };
  const turnSpread = () => {
    setWantsSpread(!wantsSpread);
    if (place.current) onPlace({ ...place.current, isSpread: !wantsSpread });
  };
  const makeNote = () =>
    run(async () => {
      if (!at) return;
      onNote?.(await marks.finish(at.of));
      marks.close();
    });
  const isReading = listening.isOn || listening.reader.isAsking || listening.reader.isPreparing;
  const mode = marks.isOn ? (
    <MarkTools
      marks={marks}
      page={at?.page ?? 1}
      problem={problem}
      isBusy={saving}
      onDone={() => void makeNote()}
    />
  ) : choosing ? (
    <ColumnTools choosing={choosing} />
  ) : isReading ? (
    <VoiceTools listening={listening} />
  ) : null;
  const trouble = listening.hint ?? (listening.isLooking ? 'Looking for the words...' : null);
  const buttons = at && (
    <PdfTools
      at={at}
      onGo={(page) => tell((pdf) => pdf.go(page))}
      onZoom={(isIn) => tell((pdf) => pdf.zoom(isIn))}
      onFind={canFind && isWhole && !finds ? () => setFinds(true) : undefined}
      onListen={words ? () => void listening.listen(at.page) : undefined}
      onMark={words && onNote ? marks.open : undefined}
      spread={canSpread ? { isOn: isSpread, turn: turnSpread } : undefined}
    />
  );
  const tools = mode ?? (
    <>
      {trouble && (
        <AppText variant="small" accessibilityLiveRegion="polite">
          {trouble}
        </AppText>
      )}
      {buttons}
    </>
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
            place.current = { in: 'pdf', page, of, within, ...(wantsSpread && { isSpread: true }) };
            onPlace(place.current);
          }}
          onFind={setFound}
          onTouch={touch}
          onDrag={listening.drag}
          lights={marks.isOn ? marks.lights : listening.lights}
          isSpread={isSpread}
          onFail={onFail}
          style={styles.fill}
        />
        {marks.draws && (
          <DrawBox onDrawn={(box) => void pages.current?.under(box).then(marks.drawn, () => undefined)} />
        )}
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
