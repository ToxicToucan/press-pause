import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { describeDay } from '@/domain/dates';
import { genres, playStates, type Game } from '@/domain/game';
import { wordsOfGoing } from '@/domain/going';
import { stateOf } from '@/domain/kinds';
import { toWords } from '@/domain/markdown';
import { wholeGame } from '@/domain/photo';
import { photoCode } from '@/domain/picture';
import { shortPlatform } from '@/domain/platform';
import { buildRecap, didIn } from '@/domain/recap';
import { starsOf } from '@/domain/score';
import { describeShortTime } from '@/domain/session';
import { useEntries, useGoings, useJournal, usePhotos, usePinned, useSessions } from '@/state/journal-provider';
import { alsoInAlbum } from '@/state/photo-album';
import { pickPhoto, usePhoto } from '@/state/photos';
import { borderWidth, space } from '@/theme';
import { inkOn } from '@/theme/ink';

import { AppText } from '../app-text';
import { Button } from '../button';
import { Cover } from '../cover';
import { CroppedPhoto } from '../cropped-photo';
import { Problem, useSave } from '../form-screen';
import { IconButton } from '../icon-button';
import { SmallStars, useSayRating } from '../stars';
import { StatusBadge, useMarkChange } from '../status-menu';
import { StatusTag, TagIcon } from '../status-tag';
import { TabGlyph } from '../tab-box';
import { useUndo } from '../undo';
import type { BoxLooks } from './box';

/** From here on the pictures stand beside the words. */
const twoColumns = 640;

/** The same lines for the same title, only to look like the back of a box. */
function barsOf(title: string) {
  let seed = [...title].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 99_991, 7);
  let path = '';
  for (let x = 0; x < 62; ) {
    seed = (seed * 137 + 11) % 99_991;
    const wide = 1 + (seed % 3);
    path += `M${x} 0h${wide}v30h-${wide}z`;
    x += wide + 1 + (Math.floor(seed / 7) % 3);
  }
  return path;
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

type MarkProps = { state: 'favorite' | 'upNext'; label: string; isOn: boolean; color: string; onPress: () => void };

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

type Props = {
  game: Game;
  colors: BoxLooks['colors'];
  width: number;
  onClose: () => void;
  onMore: () => void;
  onOpen: () => void;
};

/**
 * The back of a game's box, held up close: pictures, where the player left off, how far along it is and
 * the small print. Everything on it is the player's own. The button at the bottom goes into the game.
 */
export function BoxBack({ game, colors: [paper, bright, light, dark], width, onClose, onMore, onOpen }: Props) {
  const { id, title } = game;
  const whole = useJournal();
  const sessions = useSessions(id);
  const entries = useEntries(id);
  const goings = useGoings(id);
  const photos = usePhotos(id);
  const pinned = usePinned();
  const { toggleFavorite, toggleQueued } = useMarkChange();
  const offer = useUndo();
  const say = useSayRating();
  const { problem, run } = useSave();
  const [height, setHeight] = useState(0);
  const isWide = width >= twoColumns;
  // Always in sight, except with large text, which needs the room for the story.
  const isPinned = useWindowDimensions().fontScale <= 1.3;
  const ink = inkOn(paper, light, dark);
  const print = inkOn(dark, light);
  const accent = inkOn(paper, bright, light, dark);

  const recap = sessions && entries && goings ? buildRecap(sessions, entries, [], goings) : null;
  const { session, going } = recap ?? {};
  const did = session ? didIn(session) : null;
  const next = going && !going.todo?.doneAt ? wordsOfGoing(going) : null;
  const quote = pinned?.find((entry) => entry.gameId === id && entry.kind !== 'todo');
  const shots = (photos ?? []).filter(({ pictureId }) => pictureId).slice(0, isWide ? 3 : 2);
  const heading = next
    ? 'Where you left off'
    : did
      ? game.playState === 'beaten'
        ? 'How it ended'
        : 'What you did last'
      : playStates[game.playState];
  const facts: [string, ReactNode, string?][] = [
    ...(game.platform ? [['System', shortPlatform(game.platform), game.platform] as [string, string, string]] : []),
    ...(game.releaseYear ? [['Year', String(game.releaseYear)] as [string, string]] : []),
    ...(game.genre ? [['Type', genres[game.genre]] as [string, string]] : []),
    ['Played', game.playMinutes > 0 ? describeShortTime(game.playMinutes) : 'Not yet'],
    ...(game.lastPlayedAt ? [['Last', describeDay(game.lastPlayedAt)] as [string, string]] : []),
    ...(game.overall !== null && !game.hidesProgress ? [['Done', `${game.overall}%`] as [string, string]] : []),
    ...(game.rating
      ? [['Rating', <SmallStars key="stars" value={starsOf(game.rating)} />, say(game.rating)] as [string, ReactNode, string]]
      : []),
  ];
  const save = (work: () => Promise<void>) => void run(work);
  const addPhoto = () =>
    save(async () => {
      const photo = await pickPhoto('library');
      if (!photo) return;
      const added = await whole.photos.add(id, wholeGame, photo);
      offer(await alsoInAlbum(whole, [photo], `Added a photo to ${title}`), () => whole.photos.remove(added));
    });

  const pictures = (
    <View style={[styles.shots, isWide && styles.half, isWide ? styles.large : shots.length > 0 && styles.tall]}>
      {shots.map(({ id: shot, pictureId, description }, at) => (
        <Shot key={shot} code={photoCode(pictureId!)} words={description} at={at} />
      ))}
      {shots.length === 0 && (
        <>
          <View style={[styles.coverShot, isWide && styles.largeCover, { transform: [{ rotate: '-1.6deg' }] }]}>
            <Cover game={game} />
          </View>
          {photos && (
            <View style={styles.add}>
              <Button label="+ Photo" accessibilityLabel={`Add a photo to ${title}`} kind="quiet" small onPress={addPhoto} />
            </View>
          )}
        </>
      )}
    </View>
  );
  const story = (
    <View style={[styles.story, isWide && styles.half]}>
      <AppText variant="label" accessibilityRole="header" style={{ color: accent }}>
        {heading}
      </AppText>
      {did && (
        <View accessible accessibilityLabel={`What you did: ${did}`} style={styles.line}>
          <TabGlyph name="done" color={accent} />
          <AppText numberOfLines={isWide ? 8 : 4} style={[styles.words, { color: ink }]}>
            {did}
          </AppText>
        </View>
      )}
      {next && (
        <View accessible accessibilityLabel={`Where you were going: ${next}`} style={styles.line}>
          <TabGlyph name="forward" color={accent} />
          <AppText numberOfLines={isWide ? 8 : 4} style={[styles.words, { color: ink }]}>
            {next}
          </AppText>
        </View>
      )}
      {recap && !did && !next && (
        <AppText style={{ color: ink }}>
          Write down what you did and where you are going next, and it shows here.
        </AppText>
      )}
    </View>
  );
  /** How far along it is, and the lists it can be on. The icon beside the title changes the first. */
  const marks = (
    <View style={styles.marks}>
      <AppText numberOfLines={1} style={[styles.words, { color: accent }]}>
        {stateOf(game)}
      </AppText>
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
      <IconButton icon="dots" label={`More for ${title}`} onPress={onMore} />
    </View>
  );
  const smallPrint = (
    <View style={[styles.print, { backgroundColor: dark }]}>
      <View style={styles.facts}>
        {facts.map(([name, value, about]) => (
          <View key={name} accessible accessibilityLabel={`${name}: ${about ?? String(value)}`} style={styles.fact}>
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
      </View>
      <View accessible={false} style={styles.bars}>
        <Svg width={62} height={30} viewBox="0 0 62 30">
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
          <AppText variant="cardTitle" numberOfLines={2} maxFontSizeMultiplier={1.4} style={[styles.words, { color: print }]}>
            {title}
          </AppText>
          <StatusBadge game={game} />
          <IconButton icon="close" label="Put it back" onPress={onClose} />
        </View>
        {marks}
        <ScrollView contentContainerStyle={styles.read}>
          {quote && (
            <AppText numberOfLines={3} style={[styles.quote, { color: ink }]}>
              {`“${toWords(quote.text)}”`}
            </AppText>
          )}
          {isWide ? (
            <>
              <View style={[styles.pair, styles.high]}>
                {pictures}
                {story}
              </View>
            </>
          ) : (
            <>
              {pictures}
              {story}
            </>
          )}
          {!isPinned && smallPrint}
          <Problem text={problem} />
        </ScrollView>
        {isPinned && smallPrint}
        <View style={styles.foot}>
          <Button label="Open" tall accessibilityLabel={`Open ${title}`} onPress={onOpen} />
        </View>
      </View>
      {/* The spine goes on along the side, as it does on a real box. */}
      <View accessible={false} pointerEvents="none" style={[styles.rib, { backgroundColor: bright }]}>
        <View style={[styles.ribWords, { width: height, left: (ribWidth - height) / 2, top: (height - ribWidth) / 2 }]}>
          <AppText variant="small" accessible={false} maxFontSizeMultiplier={1} numberOfLines={1} style={{ color: inkOn(bright, dark, light) }}>
            {title}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const ribWidth = 22;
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
  // As high as its buttons, so nothing moves when they come. The badge of the timer sticks out.
  read: { flexGrow: 1, gap: space.md, padding: 10, paddingTop: 12 },
  quote: { textAlign: 'center' },
  pair: { flexDirection: 'row', gap: 18 },
  high: { flexGrow: 1, alignItems: 'center' },
  half: { flex: 1, minWidth: 0 },
  shots: { flexDirection: 'row', justifyContent: 'center', gap: 10, height: 128, paddingHorizontal: 4 },
  // Pictures take what is left of the page.
  tall: { height: 'auto', minHeight: 128, maxHeight: 230, flexGrow: 1 },
  shot: { flex: 1, borderWidth: 3, borderColor: '#f4efe2', boxShadow: '3px 3px 0 rgba(0, 0, 0, 0.4)', overflow: 'hidden' },
  caption: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.7)', paddingHorizontal: 5 },
  large: { height: 200 },
  largeCover: { width: 150 },
  coverShot: { width: 94, boxShadow: '3px 3px 0 rgba(0, 0, 0, 0.4)' },
  add: { justifyContent: 'center' },
  story: { gap: 5 },
  line: { flexDirection: 'row', gap: space.sm },
  marks: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 10, paddingRight: 6, paddingTop: 8 },
  mark: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  off: { width: markSize, height: markSize, alignItems: 'center', justifyContent: 'center', borderWidth },
  pressed: { opacity: 0.6 },
  print: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9 },
  facts: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 },
  fact: { minWidth: '33%', paddingRight: space.sm },
  bars: { backgroundColor: '#ffffff', padding: 5, borderWidth, borderColor: '#141210' },
  foot: { padding: 10, paddingTop: 8 },
});
