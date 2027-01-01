/** One day of the timeline. */

import { router } from 'expo-router';
import { memo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { photoCode } from '@/domain/pictures/picture';
import { describePlayTime } from '@/domain/sessions/session';
import {
  foldDay,
  nameDay,
  sayMoment,
  type Moment,
  type TimelineDay,
  type TimelineLink,
} from '@/domain/games/timeline';
import { useToday } from '@/state/today';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { AppText, InsideWindow } from '@/components/ui/app-text';
import { Thumbnail } from '@/components/pictures/photo-list';
import { useShowMore } from '@/components/ui/use-show-more';
import {
  openMap,
  openPerson,
  openPlace,
  openPlaces,
  openRating,
  openRead,
} from '@/components/journal/game-routes';
import { Glyph } from '@/components/journal/write-choice';

import { MarkIcon, useMarkColors } from './timeline-strip';

/** Opens the page of what a line is about. */
export function openMoment(id: string, link: TimelineLink) {
  switch (link.kind) {
    case 'places':
      return openPlaces(id);
    case 'rating':
      return openRating(id);
    case 'person':
      return openPerson(id, link.id);
    case 'place':
      return openPlace(id, link.id);
    case 'map':
      return openMap(id, link.id);
    case 'photo':
      return router.push({ pathname: '/game/[id]/photo', params: { id, photo: link.id } });
    default:
      return openRead({ id, [link.kind]: link.id });
  }
}

type OnLineProps = {
  /** When it was. Left out under something of the same time. */
  name?: string;
  side?: ReactNode;
  isFirst: boolean;
  /** Fills the square on the line. */
  isCurrent?: boolean;
  children: ReactNode;
};

/** One time on the line that runs down a timeline, and what happened then. */
export function OnLine({ name, side, isFirst, isCurrent, children }: OnLineProps) {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.day, name === undefined && styles.goesOn]}>
      <View style={[styles.line, isFirst && styles.starts]} />
      {name !== undefined && (
        <>
          <View style={[styles.knot, isCurrent && styles.current]} />
          <View style={styles.head}>
            <AppText variant="label" style={styles.name}>
              {name}
            </AppText>
            {side}
          </View>
        </>
      )}
      <InsideWindow value={true}>
        <View style={styles.rows}>{children}</View>
      </InsideWindow>
    </View>
  );
}

type Props = {
  gameId: string;
  day: TimelineDay;
  /** "Nothing for 7 weeks", above it. */
  gap: string | null;
  /** It is the one the strip points at. */
  isCurrent: boolean;
  isFirst: boolean;
  /** Where it starts, from the top of the list. */
  onPlace: (day: string, y: number) => void;
};

/** One day of a timeline: when it was, how long was played, and what happened in the order it did. */
export const Day = memo(function Day({ gameId, day, gap, isCurrent, isFirst, onPlace }: Props) {
  const now = useToday();
  const styles = useStyles(makeStyles);
  const [isOpen, setIsOpen] = useState(false);
  const { shown, more } = isOpen ? { shown: day.moments, more: 0 } : foldDay(day.moments);
  return (
    <View onLayout={({ nativeEvent }) => onPlace(day.day, nativeEvent.layout.y)}>
      {gap && (
        <View style={styles.gap}>
          <View style={styles.dots}>
            {Array.from({ length: 8 }, (_, index) => (
              <View key={index} style={styles.dot} />
            ))}
          </View>
          <AppText variant="small">{gap}</AppText>
        </View>
      )}
      <OnLine
        name={nameDay(day.day, now)}
        side={day.minutes > 0 && <AppText variant="small">{describePlayTime(day.minutes)}</AppText>}
        isFirst={isFirst && !gap}
        isCurrent={isCurrent}>
        {shown.map((moment) => (
          <MomentRow key={moment.id} gameId={gameId} moment={moment} />
        ))}
        {more > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Show ${more} more notes of ${nameDay(day.day, now)}`}
            onPress={() => setIsOpen(true)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <AppText variant="control" tone="link">
              {more} more notes
            </AppText>
          </Pressable>
        )}
      </OnLine>
    </View>
  );
});

/** One thing that happened. Each kind looks a little different. */
function MomentRow({ gameId, moment }: { gameId: string; moment: Moment }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  // Each kind of moment looks a little different. Whatever isn't named here gets the plain row at the end.
  switch (moment.kind) {
    case 'photos':
      return <PhotoRow gameId={gameId} photos={moment.photos} />;
    case 'milestone':
      return (
        <MilestoneCard
          title={moment.title}
          about={moment.about}
          mark={moment.mark}
          label={sayMoment(moment)}
          onPress={moment.link && (() => openMoment(gameId, moment.link!))}
        />
      );
    case 'session':
      return (
        <Row gameId={gameId} moment={moment}>
          {moment.did !== '' && (
            <View style={styles.said}>
              <Glyph name="done" color={colors.done} />
              <AppText numberOfLines={6} style={styles.words}>
                {moment.did}
              </AppText>
            </View>
          )}
          {moment.next && (
            <View style={styles.said}>
              <Glyph name="forward" color={colors.accent} />
              <AppText numberOfLines={3} style={styles.words}>
                {moment.next}
              </AppText>
            </View>
          )}
        </Row>
      );
    default:
      return (
        <Row gameId={gameId} moment={moment}>
          <View style={styles.said}>
            <Glyph name={moment.icon} color={colors.textMuted} />
            <View style={styles.words}>
              <AppText numberOfLines={3}>{moment.title}</AppText>
              <AppText variant="small" numberOfLines={2}>
                {moment.about}
              </AppText>
            </View>
          </View>
        </Row>
      );
  }
}

type RowProps = { gameId: string; moment: Moment; children: ReactNode };

/** What has no page of its own is only there to read. */
function Row({ gameId, moment, children }: RowProps) {
  const styles = useStyles(makeStyles);
  const { link } = moment;
  if (!link) {
    return (
      <View accessible accessibilityLabel={sayMoment(moment)} style={styles.row}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={sayMoment(moment)}
      onPress={() => openMoment(gameId, link)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

type PlateProps = {
  title: string;
  about: string | null;
  mark: Parameters<typeof useMarkColors>[0];
  /** What VoiceOver says. */
  label: string;
  /** Null for what has no page of its own. */
  onPress: (() => void) | null;
  onHold?: () => void;
  /** What VoiceOver can do with it. */
  actions?: { label: string; onPress: () => void }[];
};

/** Something large, such as beating the game or an event of the player's own. */
export function MilestoneCard({ title, about, mark, label, onPress, onHold, actions = [] }: PlateProps) {
  const styles = useStyles(makeStyles);
  const { fill, ink } = useMarkColors(mark);
  return (
    <View>
      {/* Reaches out to the line, so milestones stand out while the page flies by. */}
      <View style={styles.branch} />
      <Pressable
        accessible
        accessibilityRole={onPress ? 'button' : 'text'}
        accessibilityLabel={label}
        accessibilityActions={actions.map((action) => ({ name: action.label, label: action.label }))}
        onAccessibilityAction={({ nativeEvent }) =>
          actions.find((action) => action.label === nativeEvent.actionName)?.onPress()
        }
        disabled={!onPress}
        onPress={onPress ?? undefined}
        onLongPress={onHold}
        style={({ pressed }) => [
          styles.row,
          styles.milestone,
          { backgroundColor: fill },
          pressed && styles.pressed,
        ]}>
        <View style={[styles.said, styles.middle]}>
          <MarkIcon mark={mark} color={ink} size={22} />
          <View style={styles.words}>
            <AppText variant="label" accessibilityRole="text" style={{ color: ink }}>
              {title}
            </AppText>
            {about && (
              <AppText variant="small" numberOfLines={3} style={{ color: ink }}>
                {about}
              </AppText>
            )}
          </View>
        </View>
      </Pressable>
    </View>
  );
}

const fewPhotos = 6;

/** The photos of a day. */
function PhotoRow({
  gameId,
  photos,
}: {
  gameId: string;
  photos: Extract<Moment, { kind: 'photos' }>['photos'];
}) {
  const styles = useStyles(makeStyles);
  const { shown, moreLabel, showMore } = useShowMore(fewPhotos)(photos);
  return (
    <View style={styles.row}>
      <View style={styles.photos}>
        {shown.map((photo) => (
          <Pressable
            key={photo.id}
            accessibilityRole="imagebutton"
            accessibilityLabel={photo.description ?? 'Photo'}
            onPress={() => openMoment(gameId, { kind: 'photo', id: photo.id })}
            style={({ pressed }) => pressed && styles.pressed}>
            <Thumbnail code={photoCode(photo.pictureId)} size={84} />
          </Pressable>
        ))}
      </View>
      {photos.length === 1 && photos[0].description && <AppText>{photos[0].description}</AppText>}
      {moreLabel && (
        <Pressable accessibilityRole="button" onPress={showMore} style={styles.fold}>
          <AppText variant="control" tone="link">
            {moreLabel}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

/** Where the line is, from the left. */
const lineLeft = 5;
const lineWidth = 4;
const knot = 14;
const gutter = 30;
const headTop = 18;

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    day: { paddingLeft: gutter, paddingTop: headTop },
    goesOn: { paddingTop: 0 },
    line: {
      position: 'absolute',
      left: lineLeft,
      width: lineWidth,
      top: 0,
      bottom: 0,
      backgroundColor: colors.panelLine,
    },
    starts: { top: headTop + 4 },
    knot: {
      position: 'absolute',
      left: lineLeft + (lineWidth - knot) / 2,
      top: headTop + 4,
      width: knot,
      height: knot,
      borderWidth: lineWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.background,
    },
    current: { borderColor: colors.accent, backgroundColor: colors.accent },
    gap: { minHeight: 48, justifyContent: 'center', paddingLeft: gutter },
    dots: {
      position: 'absolute',
      left: lineLeft,
      top: 0,
      bottom: 0,
      paddingTop: 3,
      gap: 3,
      overflow: 'hidden',
    },
    dot: { width: lineWidth, height: lineWidth, backgroundColor: colors.panelLine },
    head: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      gap: space.sm,
      paddingBottom: space.sm,
    },
    name: { flexGrow: 1 },
    // Rows share the line between them.
    rows: { paddingTop: borderWidth },
    row: {
      minHeight: 48,
      justifyContent: 'center',
      gap: space.sm,
      marginTop: -borderWidth,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surface,
    },
    milestone: { borderColor: colors.line },
    branch: {
      position: 'absolute',
      left: lineLeft + lineWidth - gutter,
      width: gutter - lineLeft - lineWidth,
      top: 22,
      height: lineWidth,
      backgroundColor: colors.line,
    },
    said: { flexDirection: 'row', gap: 10 },
    middle: { alignItems: 'center' },
    words: { flex: 1 },
    photos: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    fold: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
    pressed: { opacity: 0.6 },
  });
