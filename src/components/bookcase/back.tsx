/** The back of a box, up close: the story so far, Play, a quick note, stars and the small print. */

import { router } from 'expo-router';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { describeDay } from '@/domain/basics/dates';
import { genres, playStates, type Game } from '@/domain/games/game';
import { wordsOfGoing } from '@/domain/sessions/going';
import { stateOf } from '@/domain/games/kinds';
import { toWords } from '@/domain/writing/markdown';
import { wholeGame } from '@/domain/pictures/photo';
import { photoCode } from '@/domain/pictures/picture';
import { shortPlatform } from '@/domain/games/platform';
import { buildRecap, didIn } from '@/domain/sessions/recap';
import { rate, starsOf } from '@/domain/games/score';
import { describeShortTime } from '@/domain/sessions/session';
import { useJournal } from '@/state/journal-context';
import {
  useDescription,
  useEntries,
  useGoings,
  useMaps,
  usePhotos,
  usePinned,
  useSessions,
} from '@/state/records';
import { alsoInAlbum } from '@/state/pictures/photo-album';
import { pickPhoto, usePhoto } from '@/state/pictures/photos';
import { borderWidth, keyDepth, keyDown, keyUp, space, useTheme } from '@/theme';
import { inkOn } from '@/theme/ink';

import { useKeyRoom } from '@/components/writing/above-keys';
import { AppText } from '@/components/ui/app-text';
import { changePicture } from '@/components/pictures/banner-menu';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/pictures/cover';
import { CroppedPhoto } from '@/components/pictures/cropped-photo';
import { Problem, useSave } from '@/components/page/form-screen';
import { IconButton } from '@/components/ui/icon-button';
import { PageScroll } from '@/components/page/page-scroll';
import { ProgressBar } from '@/components/ui/progress-bar';
import { SmallStars, Stars, useSayRating } from '@/components/library/stars';
import { StatusBadge, useMarkChange } from '@/components/library/status-menu';
import { goIcon, StatusTag, TagIcon } from '@/components/library/status-tag';
import { TabGlyph } from '@/components/tabs/tab-box';
import { useUndo } from '@/components/ui/undo';
import { BackAbout } from './back-about';
import { BackGoals } from './back-goals';
import { isWeb, type BoxLooks } from './box';
import { ConsoleLogo } from './console-logo';
import { QuickNote } from './quick-note';

/** From here on the pictures stand beside the words. */
const twoColumns = 640;
/** From here on the play state fits beside its icon and the buttons. */
const roomForState = 400;

/** The same lines for the same title, only to look like the back of a box. */
function barsOf(title: string) {
  let seed = [...title].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 99_991, 7);
  let path = '';
  for (let x = 0; x < 62;) {
    seed = (seed * 137 + 11) % 99_991;
    const wide = 1 + (seed % 3);
    path += `M${x} 0h${wide}v30h-${wide}z`;
    x += wide + 1 + (Math.floor(seed / 7) % 3);
  }
  return path;
}

const ditherDot = 4;
/** One color turns into the one under it, in dots that get closer with each row. */
function Dither({ color, width }: { color: string; width: number }) {
  const across = Math.ceil(width / ditherDot);
  let path = '';
  for (let x = 0; x < across; x += 1)
    for (let y = 0; y < 4; y += 1) {
      const isDrawn = [x % 4 === 0, x % 2 === 1, x % 2 === 0, x % 4 !== 1][y];
      if (isDrawn) path += `M${x} ${y}h1v1h-1z`;
    }
  return (
    <View accessible={false} pointerEvents="none" style={styles.dither}>
      <Svg width={across * ditherDot} height={4 * ditherDot} viewBox={`0 0 ${across} 4`}>
        <Path d={path} fill={color} />
      </Svg>
    </View>
  );
}

/** A picture from the game, stuck on a little crooked. */
function Shot({ code, words, at }: { code: string; words: string | null; at: number }) {
  const photo = usePhoto(code, 'small');
  return (
    <View
      accessible
      accessibilityLabel={words ?? `Photo ${at + 1}`}
      style={[styles.shot, { transform: [{ rotate: at % 2 ? '1.4deg' : '-1.6deg' }] }]}>
      {photo && <CroppedPhoto photo={photo} />}
      {words && (
        <View style={styles.caption}>
          <AppText variant="small" numberOfLines={1} style={{ color: '#ffffff' }}>
            {words}
          </AppText>
        </View>
      )}
    </View>
  );
}

type MarkProps = {
  state: 'favorite' | 'upNext';
  label: string;
  isOn: boolean;
  color: string;
  onPress: () => void;
};

/** Favorite or Up next: in its color when it is on, and only an outline when it is not. */
function Mark({ state, label, isOn, color, onPress }: MarkProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: isOn }}
      aria-checked={isOn}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={label}
      onPress={onPress}
      style={({ pressed }) => [styles.mark, pressed && styles.pressed]}>
      {isOn ? (
        <StatusTag state={state} size={markSize} />
      ) : (
        <View style={[styles.off, { borderColor: color }]}>
          <TagIcon state={state} color={color} size={22} />
        </View>
      )}
    </Pressable>
  );
}

/** The raised button at the corner. It only goes to the page of the game, without starting anything. */
function PlayButton({ title, onPress }: { title: string; onPress: () => void }) {
  const theme = useTheme();
  const { colors } = theme;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${title}`}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={`Open ${title}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.play,
        { backgroundColor: colors.accent, ...keyUp(theme, keyDepth) },
        pressed && { opacity: 0.6, ...keyDown(theme, keyDepth) },
      ]}>
      <Svg width={33} height={33} viewBox="0 0 11 11">
        <Path d={goIcon} fill={colors.onAccent} />
      </Svg>
    </Pressable>
  );
}

/** How much is in the game, in a few words. */
const countOf = (counts: [number, string][]) =>
  counts
    .filter(([count]) => count > 0)
    .map(([count, name]) => `${count} ${name}${count === 1 ? '' : 's'}`)
    .join(', ');

type Props = {
  game: Game;
  colors: BoxLooks['colors'];
  /** The made-up console, whose logo goes beside the bar code. */
  joke: BoxLooks['joke'];
  width: number;
  onClose: () => void;
  onMore: () => void;
  /** Around to the front again. */
  onTurn: () => void;
  onOpen: () => void;
};

/**
 * The back of a game's box, held up close: pictures, where the player left off, how far along it is and
 * the small print. Everything on it is the player's own, but for what the lookup says about the game. The play button at its corner goes into the game.
 * It is drawn in the colors of the cover (`boxTheme`). A wide one has room for a note, the stars and two
 * buttons, and a narrow one has a small button that opens the note over it.
 */
export function BoxBack({
  game,
  colors: [paper, bright, light, dark],
  joke,
  width,
  onClose,
  onMore,
  onTurn,
  onOpen,
}: Props) {
  const { id, title } = game;
  const whole = useJournal();
  const sessions = useSessions(id);
  const entries = useEntries(id);
  const goings = useGoings(id);
  const photos = usePhotos(id);
  const about = useDescription(id);
  const pinned = usePinned();
  const maps = useMaps(id);
  const { toggleFavorite, toggleQueued } = useMarkChange();
  const offer = useUndo();
  const say = useSayRating();
  const { problem, run } = useSave();
  const [height, setHeight] = useState(0);
  const [isNoting, setIsNoting] = useState(false);
  const { colors } = useTheme();
  const { room, makeRoom } = useKeyRoom();
  const scroller = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const scroll = useMemo(
    () => ({ scroller, place: () => offset.current, lock: () => undefined, makeRoom }),
    [makeRoom],
  );
  const isWide = width >= twoColumns;
  const ink = inkOn(paper, light, dark);
  const print = inkOn(dark, light);
  const accent = inkOn(paper, bright, light, dark);

  const recap = sessions && entries && goings ? buildRecap(sessions, entries, [], goings) : null;
  const { session, going } = recap ?? {};
  const did = session ? didIn(session) : null;
  const next = going && !going.todo?.doneAt ? wordsOfGoing(going) : null;
  /** Then it is among the goals already, with a box to tick. */
  const isGoal = Boolean(going?.todo?.goalAt);
  const quote = pinned?.find((entry) => entry.gameId === id && entry.kind !== 'todo');
  const shots = (photos ?? [])
    .filter(({ pictureId, isControls }) => pictureId && !isControls)
    .slice(0, isWide ? 3 : 2);
  const heading = next
    ? 'Where you were going'
    : did
      ? game.playState === 'beaten'
        ? 'How it ended'
        : 'What you did last'
      : playStates[game.playState];
  const facts: [string, ReactNode, string?][] = [
    ...(game.platform
      ? [['System', shortPlatform(game.platform), game.platform] as [string, string, string]]
      : []),
    ...(game.releaseYear ? [['Year', String(game.releaseYear)] as [string, string]] : []),
    ...(game.genre ? [['Type', genres[game.genre]] as [string, string]] : []),
    ...(game.players ? [['Players', game.players] as [string, string]] : []),
    ['Played', game.playMinutes > 0 ? describeShortTime(game.playMinutes) : 'Not yet'],
    ...(game.lastPlayedAt ? [['Last', describeDay(game.lastPlayedAt)] as [string, string]] : []),
    ...(game.overall !== null && !game.hidesProgress
      ? [['Done', `${game.overall}%`] as [string, string]]
      : []),
    // A wide back has them to tap.
    ...(game.rating && !isWide
      ? [
          ['Rating', <SmallStars key="stars" value={starsOf(game.rating)} />, say(game.rating)] as [
            string,
            ReactNode,
            string,
          ],
        ]
      : []),
  ];
  const todos =
    entries?.filter(({ kind, doneAt, parentId }) => kind === 'todo' && !doneAt && !parentId) ?? [];
  const inside = countOf([
    [todos.length, 'to-do'],
    [entries?.filter(({ kind }) => kind !== 'todo').length ?? 0, 'note'],
    [maps?.length ?? 0, 'map'],
  ]);
  const save = (work: () => Promise<void>) => void run(work);
  const addPhoto = () =>
    save(async () => {
      const photo = await pickPhoto('library');
      if (!photo) return;
      const added = await whole.photos.add(id, wholeGame, photo);
      offer(await alsoInAlbum(whole, [photo], `Added a photo to ${title}`), () => whole.photos.remove(added));
    });

  const pictures = (
    <View style={[styles.shots, isWide ? styles.large : shots.length > 0 && styles.tall]}>
      {shots.map(({ id: shot, pictureId, description }, at) => (
        <Shot key={shot} code={photoCode(pictureId!)} words={description} at={at} />
      ))}
      {shots.length === 0 && (
        <>
          <View
            style={[styles.coverShot, isWide && styles.largeCover, { transform: [{ rotate: '-1.6deg' }] }]}>
            <Cover game={game} />
          </View>
          {photos && (
            <View style={styles.add}>
              <Button
                label="+ Photo"
                accessibilityLabel={`Add a photo to ${title}`}
                kind="quiet"
                small
                onPress={addPhoto}
              />
            </View>
          )}
        </>
      )}
    </View>
  );
  const story = (
    <View style={styles.story}>
      <AppText variant="label" accessibilityRole="header" style={{ color: accent }}>
        {heading}
      </AppText>
      {next && !isGoal && (
        <View accessible accessibilityLabel={`Where you were going: ${next}`} style={styles.line}>
          <TabGlyph name="forward" color={accent} />
          <AppText numberOfLines={isWide ? 6 : 4} style={[styles.words, { color: ink }]}>
            {next}
          </AppText>
        </View>
      )}
      {entries && (
        <BackGoals
          gameId={id}
          entries={entries}
          besides={isGoal ? undefined : going?.todo?.id}
          room={isWide ? 5 : 3}
          ink={ink}
        />
      )}
      {game.overall !== null && !game.hidesProgress && game.overall < 100 && (
        <View accessible accessibilityLabel={`${game.overall}% done`} style={[styles.line, styles.level]}>
          <View style={styles.words}>
            <ProgressBar fraction={game.overall / 100} />
          </View>
          <AppText variant="small" style={{ color: ink }}>{`${game.overall}%`}</AppText>
        </View>
      )}
      {did && (
        <View accessible accessibilityLabel={`What you did: ${did}`} style={styles.line}>
          <TabGlyph name="done" color={accent} />
          <AppText numberOfLines={isWide ? 6 : 4} style={[styles.words, { color: ink }]}>
            {did}
          </AppText>
        </View>
      )}
      {recap && !did && !next && !about && (
        <AppText style={{ color: ink }}>
          Write down what you did and where you are going next, and it shows here.
        </AppText>
      )}
      {inside !== '' && (
        <AppText variant="small" style={{ color: ink }}>
          {inside}
        </AppText>
      )}
    </View>
  );
  /** How far along it is, and the lists it can be on. Its icon changes the first. */
  const marks = (
    <View style={styles.marks}>
      {/* On a narrow back the icon says it alone, because one letter and dots say nothing. */}
      <AppText numberOfLines={1} style={[styles.words, { color: accent }]}>
        {width >= roomForState ? stateOf(game) : ''}
      </AppText>
      <StatusBadge game={game} />
      <Mark
        state="favorite"
        label="Favorite"
        isOn={game.favorite}
        color={ink}
        onPress={() => save(() => toggleFavorite(game))}
      />
      <Mark
        state="upNext"
        label="Up next"
        isOn={game.queuePosition !== null}
        color={ink}
        onPress={() => save(() => toggleQueued(game))}
      />
      {!isWide && <IconButton icon="notes" label="Quick note" onPress={() => setIsNoting(true)} />}
      <IconButton icon="turn" label="Turn it around" onPress={onTurn} />
      <IconButton icon="dots" label={`More for ${title}`} onPress={onMore} />
    </View>
  );
  /** What is used most and isn't on the back already. The rest is under More. */
  const settings = (
    <View style={styles.settings}>
      <View style={[styles.rate, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <Stars
          small
          value={game.rating && starsOf(game.rating)}
          onChange={(stars) =>
            save(async () => {
              await whole.games.setStatus(id, { rating: stars === null ? null : rate(stars, 'stars') });
            })
          }
        />
      </View>
      <View style={styles.button}>
        <Button label="Change cover" kind="quiet" small onPress={() => changePicture(id)} />
      </View>
      <View style={styles.button}>
        <Button
          label="Edit details"
          kind="quiet"
          small
          onPress={() => router.push({ pathname: '/game/[id]/edit', params: { id } })}
        />
      </View>
    </View>
  );
  const makers = [
    game.developer && `Made by ${game.developer}`,
    game.publisher && game.publisher !== game.developer && `Published by ${game.publisher}`,
  ]
    .filter(Boolean)
    .join(' · ');
  /** Before a game is started it is what the back is for. Later the player's own story comes first. */
  const isStarted = Boolean(did || next);
  const blurb = (about || makers) !== '' && about !== undefined && (
    <View style={styles.story}>
      {about !== '' && (
        <BackAbout text={about} lines={isWide || !isStarted ? 6 : 3} accent={accent} ink={ink} />
      )}
      {makers !== '' && !isWide && (
        <AppText variant="small" style={{ color: ink }}>
          {makers}
        </AppText>
      )}
    </View>
  );
  /** The end of the page, as black as the strip under it, so that the two become one. */
  const smallPrint = (
    <View>
      <Dither color={dark} width={width} />
      <View style={[styles.facts, { backgroundColor: dark }]}>
        {/* Pulled further up than it goes, it is black there too. */}
        {!isWeb && <View pointerEvents="none" style={[styles.under, { backgroundColor: dark }]} />}
        {facts.map(([name, value, about]) => (
          <View
            key={name}
            accessible
            accessibilityLabel={`${name}: ${about ?? String(value)}`}
            style={[styles.fact, isWide && styles.sixth]}>
            <AppText variant="small" style={{ color: print, opacity: 0.8 }}>
              {name}
            </AppText>
            {typeof value === 'string' ? (
              <AppText variant="small" numberOfLines={1} style={{ color: print }}>
                {value}
              </AppText>
            ) : (
              value
            )}
          </View>
        ))}
        {makers !== '' && isWide && (
          <AppText variant="small" numberOfLines={2} style={[styles.slogan, { color: print }]}>
            {makers}
          </AppText>
        )}
        {joke && (
          <AppText variant="small" numberOfLines={2} style={[styles.slogan, { color: print }]}>
            {joke.gag}
          </AppText>
        )}
      </View>
    </View>
  );
  /** All that stays in sight, so the story gets the room. */
  const strip = (
    <View style={[styles.strip, { backgroundColor: dark }]}>
      {joke ? (
        <ConsoleLogo joke={joke} colors={[paper, bright, light, dark]} height={stripHeight} />
      ) : (
        <View />
      )}
      <View accessible={false} style={styles.bars}>
        <Svg width={50} height={stripHeight - 8} viewBox="0 0 62 30" preserveAspectRatio="none">
          <Path d={barsOf(title)} fill="#141210" />
        </Svg>
      </View>
    </View>
  );
  return (
    <View
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      style={[styles.back, { backgroundColor: dark }]}>
      <View style={[styles.sheet, { backgroundColor: paper }]}>
        <View style={[styles.top, { backgroundColor: dark, borderColor: bright }]}>
          <AppText
            variant="cardTitle"
            numberOfLines={2}
            maxFontSizeMultiplier={1.4}
            style={[styles.words, { color: print }]}>
            {title}
          </AppText>
          <PlayButton title={title} onPress={onOpen} />
          <IconButton icon="close" label="Put it back" onPress={onClose} />
        </View>
        {marks}
        <ScrollView
          ref={scroller}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={32}
          onScroll={({ nativeEvent }) => {
            offset.current = nativeEvent.contentOffset.y;
          }}
          contentContainerStyle={[styles.page, room > 0 && { paddingBottom: room }]}>
          <PageScroll value={scroll}>
            <View style={styles.read}>
              {quote && (
                <AppText numberOfLines={3} style={[styles.quote, { color: ink }]}>
                  {`“${toWords(quote.text)}”`}
                </AppText>
              )}
              {isWide ? (
                <View style={[styles.pair, styles.high]}>
                  <View style={[styles.half, styles.besides]}>
                    {pictures}
                    {blurb}
                  </View>
                  <View style={[styles.half, styles.column]}>
                    {story}
                    <QuickNote gameId={id} besides={quote?.id} />
                    {settings}
                  </View>
                </View>
              ) : (
                <>
                  {pictures}
                  {!isStarted && blurb}
                  {story}
                  {isStarted && blurb}
                </>
              )}
              <Problem text={problem} />
            </View>
          </PageScroll>
          {smallPrint}
        </ScrollView>
        {strip}
        {isNoting && !isWide && (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close the note"
              onPress={() => setIsNoting(false)}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.over}>
              <QuickNote gameId={id} besides={quote?.id} isOver onDone={() => setIsNoting(false)} />
            </View>
          </>
        )}
      </View>
      {/* The spine goes on along the side, as it does on a real box. */}
      <View accessible={false} pointerEvents="none" style={[styles.rib, { backgroundColor: bright }]}>
        <View
          style={[
            styles.ribWords,
            { width: height, left: (ribWidth - height) / 2, top: (height - ribWidth) / 2 },
          ]}>
          <AppText
            variant="small"
            accessible={false}
            maxFontSizeMultiplier={1}
            numberOfLines={1}
            style={{ color: inkOn(bright, dark, light) }}>
            {title}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const ribWidth = 22;
const stripHeight = 24;
const markSize = 30;

const styles = StyleSheet.create({
  back: { flex: 1, flexDirection: 'row', padding: 5, overflow: 'hidden' },
  sheet: { flex: 1, minWidth: 0, overflow: 'hidden' },
  rib: { width: ribWidth, marginLeft: 4, overflow: 'hidden' },
  ribWords: {
    position: 'absolute',
    height: ribWidth,
    justifyContent: 'center',
    paddingLeft: 14,
    transform: [{ rotate: '90deg' }],
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: 10,
    paddingRight: 6,
    paddingTop: 4,
    paddingBottom: 9,
    borderBottomWidth: 4,
  },
  words: { flex: 1 },
  page: { flexGrow: 1 },
  read: { flexGrow: 1, gap: space.md, padding: 10, paddingTop: 12 },
  quote: { textAlign: 'center' },
  pair: { flexDirection: 'row', gap: 18 },
  high: { flexGrow: 1, alignItems: 'flex-start' },
  half: { flex: 1, minWidth: 0 },
  shots: { flexDirection: 'row', justifyContent: 'center', gap: 10, height: 128, paddingHorizontal: 4 },
  // Pictures take what is left of the page.
  tall: { height: 'auto', minHeight: 128, maxHeight: 230, flexGrow: 1 },
  shot: {
    flex: 1,
    borderWidth: 3,
    borderColor: '#f4efe2',
    boxShadow: '3px 3px 0 rgba(0, 0, 0, 0.4)',
    overflow: 'hidden',
  },
  caption: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: 5,
  },
  large: { height: 250 },
  largeCover: { width: 185 },
  coverShot: { width: 94, boxShadow: '3px 3px 0 rgba(0, 0, 0, 0.4)' },
  add: { justifyContent: 'center' },
  story: { gap: 5 },
  besides: { gap: 16 },
  column: { gap: 12, alignSelf: 'stretch', justifyContent: 'space-between' },
  settings: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  rate: { borderWidth, justifyContent: 'center' },
  button: { flexGrow: 1, flexBasis: 82 },
  // Under the title, clear of the keys.
  over: { position: 'absolute', left: space.sm, right: space.sm, top: 62 },
  line: { flexDirection: 'row', gap: space.sm },
  marks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 10,
    paddingRight: 6,
    paddingTop: 8,
  },
  mark: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { width: markSize, height: markSize, alignItems: 'center', justifyContent: 'center', borderWidth },
  pressed: { opacity: 0.6 },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 6,
    paddingHorizontal: 10,
    paddingTop: 4,
    paddingBottom: 6,
  },
  under: { position: 'absolute', left: 0, right: 0, top: '100%', height: 600 },
  fact: { minWidth: '33%', paddingRight: space.sm },
  dither: { height: 4 * ditherDot, overflow: 'hidden' },
  slogan: { width: '100%' },
  sixth: { minWidth: '16%' },
  bars: {
    backgroundColor: '#ffffff',
    paddingVertical: 3,
    paddingHorizontal: 5,
    borderWidth,
    borderColor: '#141210',
  },
  play: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center', borderWidth },
  level: { alignItems: 'center' },
});
