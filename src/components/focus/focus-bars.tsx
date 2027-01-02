/** The buttons around Focus Mode: the timer, what can be added, and Back. */

import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Game } from '@/domain/games/game';
import { wholeGame } from '@/domain/pictures/photo';
import { canDictate } from '@/state/dictation';
import { buzz } from '@/state/haptics';
import { useJournal } from '@/state/journal-context';
import { alsoInAlbum } from '@/state/pictures/photo-album';
import { space } from '@/theme';
import { useClockHeight, useLayout, useScreenInsets } from '@/theme/layout';

import { Button } from '@/components/ui/button';
import { Menu } from '@/components/ui/menu';
import { SlidingText } from '@/components/ui/sliding-text';
import { useUndo } from '@/components/ui/undo';
import { ways } from '@/components/pictures/new-photos';
import { PauseMark, StartMark } from '@/components/session/pause-mark';
import { usePauseSession, useStartSession } from '@/components/session/session-button';
import { sessionWords } from '@/components/session/session-words';
import { openTime, useSessionClock } from '@/components/session/timer';
import { StripBack } from '@/components/tabs/strip-back';
import { ActionBox, TabGlyph, tabGap, useTabLine } from '@/components/tabs/tab-box';
import type { TabIcon } from '@/components/tabs/tab-icons';
import { startMemo } from '@/components/writing/memo-button';
import { MicIcon } from '@/components/writing/mic-icon';

type Draw = (color: string) => ReactNode;
export type FocusKey = { label: string; about: string; icon: TabIcon | Draw; onPress: () => void };

/** The timer as one button: tap to pause and go on, hold to correct it. Null without a clock. */
export function useTimerKey({ id, title }: Game): (FocusKey & { onHold: () => void }) | null {
  const session = useSessionClock(id);
  const { pause, resume } = usePauseSession();
  const start = useStartSession();
  const offer = useUndo();
  if (!session || session.state === 'untimed') return null;
  const { state, clock } = session;
  const attempt = (save: () => Promise<unknown>) => () => {
    buzz('tick');
    save().catch(() => offer("That didn't save", save, 'Try again'));
  };
  const onHold = () => openTime(id);
  const going: Draw = (color) => <StartMark height={16} color={color} />;
  const paused: Draw = (color) => <PauseMark height={16} color={color} />;
  switch (state) {
    case 'playing':
      return {
        label: clock,
        about: `${sessionWords.pause}. Pause the session of ${title}. This session ${clock}`,
        icon: going,
        onPress: attempt(() => pause(id)),
        onHold,
      };
    case 'paused':
      return {
        label: clock,
        about: `${sessionWords.resume}. Resume the session of ${title}. This session ${clock}`,
        icon: paused,
        onPress: attempt(() => resume(id)),
        onHold,
      };
    case 'forgotten':
      return {
        label: 'Playing?',
        about: `Still playing? Check the time of ${title}`,
        icon: going,
        onPress: onHold,
        onHold,
      };
    case 'none':
      return {
        label: 'Start',
        about: `${sessionWords.start}. Start a session of ${title}`,
        icon: going,
        onPress: attempt(() => start(id)),
        onHold,
      };
  }
}

/** + Note, Photo and Voice. Voice is left out where the phone can't type up speech. */
export const addKeys = (gameId: string, onNote: () => void, onPhoto: () => void): FocusKey[] => [
  { label: '+ Note', about: 'Add a note', icon: 'notes', onPress: onNote },
  {
    label: 'Photo',
    about: 'Add a photo',
    icon: (color) => <TabGlyph name="covers" color={color} />,
    onPress: onPhoto,
  },
  ...(canDictate
    ? [
        {
          label: 'Voice',
          about: 'Voice memo',
          icon: (color: string) => <MicIcon color={color} />,
          onPress: () => startMemo(gameId),
        },
      ]
    : []),
];

type BarProps = { timer: ReturnType<typeof useTimerKey>; onBack: () => void };

/** How wide the column is beside a phone on its side, where there is no strip with a clock. */
export const columnWidth = 76;

/**
 * Everything in one column: in the strip under the clock on iPhone Duo, or at the side of a phone that lies
 * down. It keeps its room while the buttons are away, or a website would be laid out again each time.
 */
export function FocusColumn({
  timer,
  adds,
  isAway,
  width,
  onBack,
}: BarProps & { adds: FocusKey[]; isAway: boolean; width: number }) {
  const { rail, inClockStrip } = useLayout();
  const insets = useScreenInsets();
  const clock = useClockHeight();
  const side = inClockStrip && rail ? rail : 'right';
  const line = useTabLine(side === 'left' ? 'right' : 'left');
  if (isAway) return null;
  const top = inClockStrip ? clock : insets.top;
  return (
    <View style={[styles.column, { top, [side]: 0, width }]}>
      <View
        style={[
          styles.keys,
          { [side === 'left' ? 'paddingLeft' : 'paddingRight']: inClockStrip ? 0 : insets[side] },
        ]}>
        {timer && (
          <View style={line}>
            <ActionBox
              fixed
              icon={timer.icon}
              label={timer.label}
              accessibilityLabel={timer.about}
              onPress={timer.onPress}
              onLongPress={timer.onHold}
            />
          </View>
        )}
        <View style={[line, styles.apart]} />
        {adds.map(({ label, about, icon, onPress }) => (
          <View key={label} style={[line, { paddingBottom: tabGap }]}>
            <ActionBox fixed icon={icon} label={label} accessibilityLabel={about} onPress={onPress} />
          </View>
        ))}
        <View style={[line, styles.fill]} />
        {inClockStrip ? (
          <StripBack onPress={onBack} />
        ) : (
          <View style={[line, { paddingBottom: insets.bottom + space.sm }]}>
            <ActionBox fixed icon="back" label="Back" accessibilityLabel="Back" onPress={onBack} />
          </View>
        )}
      </View>
    </View>
  );
}

/** Back, the game and the timer, over an upright page. */
export function FocusHeader({ title, timer, onBack }: BarProps & { title: string }) {
  return (
    <View style={styles.header}>
      <Button label="Back" kind="quiet" small onPress={onBack} />
      <SlidingText bold tone="onBackground" style={styles.fill}>
        {title}
      </SlidingText>
      {timer && (
        <Button
          label={timer.label}
          small
          kind="quiet"
          icon={typeof timer.icon === 'string' ? undefined : timer.icon}
          accessibilityLabel={timer.about}
          accessibilityHint="Hold it to change the time"
          onPress={timer.onPress}
          onLongPress={timer.onHold}
        />
      )}
    </View>
  );
}

/** What can be added, in reach of the thumb. */
export const FocusFoot = ({ adds, bottom }: { adds: FocusKey[]; bottom: number }) => (
  <View style={[styles.foot, { paddingBottom: bottom + space.sm }]}>
    {adds.map(({ label, about, onPress }) => (
      <View key={label} style={styles.third}>
        <Button label={label} kind="quiet" small accessibilityLabel={about} onPress={onPress} />
      </View>
    ))}
  </View>
);

/** Where a photo comes from. It goes with the photos of the whole game. */
export function usePhotoMenu(gameId: string) {
  const journal = useJournal();
  const offer = useUndo();
  const [isOpen, setIsOpen] = useState(false);
  const add = async (get: (typeof ways)[number][2]) => {
    try {
      const photo = await get();
      if (!photo) return;
      const id = await journal.photos.add(gameId, wholeGame, photo);
      offer(await alsoInAlbum(journal, [photo], 'Added the photo'), () => journal.photos.remove(id));
    } catch {
      offer("The photo didn't save", () => add(get), 'Try again');
    }
  };
  return {
    isOpen,
    open: () => setIsOpen(true),
    menu: isOpen && (
      <Menu
        title="Photo"
        onClose={() => setIsOpen(false)}
        items={ways.map(([label, , get]) => ({ label, onPress: () => void add(get) }))}
      />
    ),
  };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  column: { position: 'absolute', bottom: 0 },
  keys: { flex: 1 },
  apart: { height: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm },
  foot: { flexDirection: 'row', gap: space.sm, paddingTop: space.sm, paddingHorizontal: space.sm },
  third: { flex: 1 },
});
