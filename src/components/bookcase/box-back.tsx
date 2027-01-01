/** The back of a box, up close: the story so far, Play, a quick note, stars and the small print. */

import { router } from 'expo-router';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { describeDay } from '@/domain/basics/dates';
import { genres, playStates, type Game, type PlayState } from '@/domain/games/game';
import { wordsOfGoing } from '@/domain/sessions/going';
import { stateOf } from '@/domain/games/kinds';
import { toWords } from '@/domain/writing/markdown';
import { wholeGame } from '@/domain/pictures/photo';
import { photoCode } from '@/domain/pictures/picture';
import { shortPlatform } from '@/domain/games/platform';
import { buildRecap, didIn } from '@/domain/sessions/recap';
import { makeRating, starsOf } from '@/domain/games/score';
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
import { useToday } from '@/state/today';
import { borderWidth, keyDepth, keyDown, keyUp, space, useTheme } from '@/theme';
import { inkOn } from '@/theme/ink';

import { useKeyboardRoom } from '@/components/writing/above-keyboard';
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
import { goIcon, TagIcon } from '@/components/library/status-tag';
import { TabGlyph } from '@/components/tabs/tab-box';
import { useUndo } from '@/components/ui/undo';
import { rectOf } from '@/components/ui/rect';
import { BackAbout } from './back-about';
import { BackGoals } from './back-goals';
import { useBackSwipes } from './back-swipes';
import { BottomStrip } from './bottom-strip';
import { isWeb, type BoxLooks } from './box';
import { QuickNote } from './quick-note';
import { PrintedHeading } from './printed-heading';
import { putBackHeight, usePutBack } from './put-back';
import type { Grip } from './up-close-box';

/** From here on the pictures stand beside the words. */
const twoColumns = 640;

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

/** A picture from the game, with a white edge as on a printed box. */
function Shot({ code, words, at }: { code: string; words: string | null; at: number }) {
  const photo = usePhoto(code, 'small');
  return (
    <View accessible accessibilityLabel={words ?? `Photo ${at + 1}`} style={styles.shot}>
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

type TileProps = { state: PlayState | 'favorite' | 'upNext'; isOn: boolean; color: string };

/** As large as the buttons in its row. In its own color when it is on. */
function Tile({ state, isOn, color }: TileProps) {
  const theme = useTheme();
  const { colors, status } = theme;
  const own = isOn && state !== 'notStarted' ? status[state] : { fill: colors.surfaceRaised, ink: color };
  return (
    <View style={[styles.tile, keyUp(theme, keyDepth), { backgroundColor: own.fill }]}>
      <TagIcon state={state} color={own.ink} size={22} />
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
      style={({ pressed }) => pressed && styles.pressed}>
      <Tile state={state} isOn={isOn} color={color} />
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
  grip: SharedValue<Grip>;
  /** The ones beside it on its shelf. */
  hasBefore: boolean;
  hasAfter: boolean;
  onBeside: (way: 1 | -1) => void;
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
  grip,
  hasBefore,
  hasAfter,
  onBeside,
  onClose,
  onMore,
  onTurn,
  onOpen,
}: Props) {
  const { id, title } = game;
  const whole = useJournal();
  const now = useToday();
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
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const { fontScale } = useWindowDimensions();
  const { colors } = useTheme();
  const { room, makeRoom } = useKeyboardRoom();
  const scroller = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const scroll = useMemo(
    () => ({ scroller, place: () => offset.current, lock: () => undefined, makeRoom }),
    [makeRoom],
  );
  const isWide = width >= twoColumns;
  const ink = inkOn(paper, light, dark);
  const print = inkOn(dark, light);
  const onBright = inkOn(bright, dark, light);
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
      : // A wide back says the play state on top already.
        isWide
        ? 'Your goals'
        : playStates[game.playState];
  const facts: [string, ReactNode, string?][] = [
    ...(game.platform
      ? [['System', shortPlatform(game.platform), game.platform] as [string, string, string]]
      : []),
    ...(game.releaseYear ? [['Year', String(game.releaseYear)] as [string, string]] : []),
    ...(game.genre ? [['Type', genres[game.genre]] as [string, string]] : []),
    ...(game.players ? [['Players', game.players] as [string, string]] : []),
    ['Played', game.playMinutes > 0 ? describeShortTime(game.playMinutes) : 'Not yet'],
    ...(game.lastPlayedAt ? [['Last', describeDay(game.lastPlayedAt, now)] as [string, string]] : []),
    // Until then a bar says it, further down.
    ...(game.overall === 100 && !game.hidesProgress ? [['Done', '100%'] as [string, string]] : []),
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

  /** The cover, and beside it what is known about the game, like a card in a shop. */
  const art = (
    <View style={[styles.art, isWide && styles.wideArt]}>
      <View style={[styles.coverShot, isWide && styles.largeCover]}>
        <Cover game={game} outline={bright} fills />
      </View>
      <View style={[styles.facts, { backgroundColor: dark, borderColor: bright }]}>
        {facts.map(([name, value, whole], at) => (
          <View
            key={name}
            accessible
            accessibilityLabel={`${name}: ${whole ?? String(value)}`}
            style={[
              styles.fact,
              // The first one is the band on top, as on a printed table.
              at === 0
                ? { backgroundColor: bright }
                : { borderTopWidth: at > 1 ? 1 : 0, borderColor: bright },
            ]}>
            <AppText variant="small" style={{ color: at === 0 ? onBright : print }}>
              {name}
            </AppText>
            {typeof value === 'string' ? (
              <AppText
                variant="small"
                numberOfLines={1}
                style={[styles.value, { color: at === 0 ? onBright : print }]}>
                {value}
              </AppText>
            ) : (
              value
            )}
          </View>
        ))}
      </View>
    </View>
  );
  const pictures = shots.length > 0 && (
    <View style={styles.shots}>
      {shots.map(({ id: shot, pictureId, description }, at) => (
        <Shot key={shot} code={photoCode(pictureId!)} words={description} at={at} />
      ))}
    </View>
  );
  /** Narrow, the description is a box under the cover. Opened, or with large text, it takes the whole width. */
  const isBoxed = !isWide && Boolean(about) && !isAboutOpen && fontScale <= roomyScale;
  const goals = (
    <View style={styles.story}>
      <PrintedHeading words={isBoxed ? 'Your goals' : heading} color={accent} />
      {next && !isGoal && (
        <View accessible accessibilityLabel={`Where you were going: ${next}`} style={styles.line}>
          <TabGlyph name="forward" color={accent} />
          <AppText numberOfLines={isWide || isBoxed ? 6 : 4} style={[styles.words, { color: ink }]}>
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
          isNarrow={isBoxed}
          ink={ink}>
          {photos && shots.length === 0 && (
            <Button
              label="+ Photo"
              accessibilityLabel={`Add a photo to ${title}`}
              kind="quiet"
              small
              onPress={addPhoto}
            />
          )}
        </BackGoals>
      )}
    </View>
  );
  const rest = (
    <View style={styles.story}>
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
          Your story starts here. Write down what you did, and it gets printed on this box.
        </AppText>
      )}
      {inside !== '' && (
        <AppText variant="small" style={{ color: ink }}>
          {`Inside: ${inside}`}
        </AppText>
      )}
    </View>
  );
  /** How far along it is, and the lists it can be on. Its icon changes the first. */
  const marks = (
    <View style={[styles.marks, isWide && styles.wideMarks]}>
      {/* On a narrow back the icon says it alone, so the six fill the row evenly. */}
      {isWide && (
        <AppText numberOfLines={1} style={[styles.words, { color: print }]}>
          {stateOf(game)}
        </AppText>
      )}
      <StatusBadge game={game}>
        <Tile state={game.playState} isOn color={print} />
      </StatusBadge>
      <Mark
        state="favorite"
        label="Favorite"
        isOn={game.favorite}
        color={print}
        onPress={() => save(() => toggleFavorite(game))}
      />
      <Mark
        state="upNext"
        label="Up next"
        isOn={game.queuePosition !== null}
        color={print}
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
              await whole.games.setStatus(id, { rating: stars === null ? null : makeRating(stars, 'stars') });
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
  const words = about ? (
    <BackAbout
      text={about}
      lines={isWide ? 6 : isBoxed ? 11 : 3}
      isOpen={isAboutOpen}
      onToggle={() => setIsAboutOpen(!isAboutOpen)}
      frame={isBoxed ? { back: dark, line: bright, head: onBright } : undefined}
      accent={accent}
      ink={isBoxed ? print : ink}
    />
  ) : null;
  /** The end of the page, as black as the strip under it, so that the two become one. */
  const smallPrint = (
    <View>
      <Dither color={dark} width={width} />
      <View style={[styles.end, { backgroundColor: dark }]}>
        {/* Pulled further up than it goes, it is black there too. */}
        {!isWeb && <View pointerEvents="none" style={[styles.under, { backgroundColor: dark }]} />}
        {makers !== '' && !isWide && (
          <AppText variant="small" style={{ color: print }}>
            {makers}
          </AppText>
        )}
        {joke && (
          <AppText variant="small" numberOfLines={2} style={{ color: print }}>
            {joke.gag}
          </AppText>
        )}
      </View>
    </View>
  );
  const head = useRef<ViewInstance>(null);
  const hasPutBack = usePutBack();
  const swipes = useBackSwipes({
    grip,
    isAtTop: (y) => {
      const top = rectOf(head.current);
      return offset.current <= 0 || (top !== null && y < top.y + top.height);
    },
    still: (on) => scroller.current?.setNativeProps?.({ scrollEnabled: !on }),
    isOff: isNoting || room > 0,
    hasBefore,
    hasAfter,
    onBeside,
    onClose,
  });
  return (
    <View
      {...swipes}
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      style={[styles.back, { backgroundColor: dark }]}>
      <View style={[styles.sheet, { backgroundColor: paper }]}>
        <View
          ref={head}
          collapsable={false}
          style={[
            styles.top,
            { backgroundColor: dark, borderColor: bright },
            hasPutBack && { paddingTop: putBackHeight },
          ]}>
          <View style={styles.name}>
            <AppText
              variant="cardTitle"
              numberOfLines={2}
              maxFontSizeMultiplier={1.4}
              style={[styles.words, { color: print }]}>
              {title}
            </AppText>
            <PlayButton title={title} onPress={onOpen} />
          </View>
          {marks}
        </View>
        <ScrollView
          ref={scroller}
          keyboardShouldPersistTaps="handled"
          // Pulled down at its top, the whole box comes along instead.
          bounces={false}
          scrollEventThrottle={32}
          onScroll={({ nativeEvent }) => {
            offset.current = nativeEvent.contentOffset.y;
          }}
          contentContainerStyle={[styles.page, room > 0 && { paddingBottom: room }]}>
          <PageScroll value={scroll}>
            <View style={styles.read}>
              {quote && (
                <AppText variant="label" numberOfLines={3} style={[styles.quote, { color: ink }]}>
                  {`“${toWords(quote.text)}”`}
                </AppText>
              )}
              {isWide ? (
                <View style={[styles.pair, styles.high]}>
                  <View style={[styles.half, styles.besides]}>
                    {art}
                    {words}
                    {makers !== '' && about !== undefined && (
                      <AppText variant="small" style={{ color: ink }}>
                        {makers}
                      </AppText>
                    )}
                    {pictures}
                  </View>
                  <View style={[styles.half, styles.column]}>
                    <View style={styles.story}>
                      {goals}
                      {rest}
                    </View>
                    <QuickNote gameId={id} besides={quote?.id} />
                    {settings}
                  </View>
                </View>
              ) : (
                <>
                  {art}
                  {/* The goals are as wide as the facts above them, and the description as the cover. */}
                  <View style={isBoxed ? styles.split : styles.stack}>
                    {words && <View style={isBoxed && styles.underCover}>{words}</View>}
                    <View style={isBoxed && styles.half}>{goals}</View>
                  </View>
                  {rest}
                  {pictures}
                </>
              )}
              <Problem text={problem} />
            </View>
          </PageScroll>
          {smallPrint}
        </ScrollView>
        <BottomStrip game={game} joke={joke} colors={[paper, bright, light, dark]} />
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
/** How wide the cover is on a narrow back, and the description under it. */
const coverSize = 126;
/** With larger text than this the description needs more than the width of the cover. */
const roomyScale = 1.3;
/** From the sides of the page to everything on it. */
const edge = 10;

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
  top: { gap: 10, paddingHorizontal: edge, paddingTop: 6, paddingBottom: 12, borderBottomWidth: 4 },
  name: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  words: { flex: 1 },
  page: { flexGrow: 1 },
  read: { flexGrow: 1, gap: space.md, padding: edge, paddingTop: 12 },
  quote: { textAlign: 'center' },
  pair: { flexDirection: 'row', gap: 18 },
  underCover: { width: coverSize },
  stack: { gap: space.md },
  split: { flexDirection: 'row', gap: space.md },
  high: { flexGrow: 1, alignItems: 'flex-start' },
  half: { flex: 1, minWidth: 0 },
  art: { flexDirection: 'row', alignItems: 'stretch', gap: space.md },
  wideArt: { gap: 18 },
  shots: { flexDirection: 'row', justifyContent: 'center', gap: space.md, height: 150 },
  shot: {
    flex: 1,
    borderWidth: 3,
    borderColor: '#f4efe2',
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
  largeCover: { width: 185, minHeight: 248 },
  // As high as the facts beside it, however many there are.
  coverShot: { width: coverSize, minHeight: 168 },
  story: { gap: 5 },
  besides: { gap: 16 },
  column: { gap: 12, alignSelf: 'stretch', justifyContent: 'space-between' },
  settings: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  rate: { borderWidth, justifyContent: 'center' },
  button: { flexGrow: 1, flexBasis: 82 },
  // Under the title, clear of the keys.
  over: { position: 'absolute', left: space.sm, right: space.sm, top: 122 },
  line: { flexDirection: 'row', gap: space.sm },
  marks: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wideMarks: { gap: space.sm },
  tile: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderWidth },
  pressed: { opacity: 0.6 },
  end: { paddingHorizontal: 10, paddingTop: 4, paddingBottom: 6 },
  under: { position: 'absolute', left: 0, right: 0, top: '100%', height: 600 },
  dither: { height: 4 * ditherDot, overflow: 'hidden' },
  facts: { flex: 1, minWidth: 0, borderWidth },
  fact: {
    flexGrow: 1,
    minHeight: 23,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.sm,
  },
  value: { flexShrink: 1, textAlign: 'right' },
  play: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center', borderWidth },
  level: { alignItems: 'center' },
});
