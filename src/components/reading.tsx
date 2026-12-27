import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { SharedDocument } from '@/domain/document';
import type { Statement } from '@/domain/narration';
import type { Line, Passage, Reading } from '@/domain/reading';
import { lockScreenTitles } from '@/state/lock-screen';
import { space } from '@/theme';

import { AppText } from './app-text';
import { BackLink } from './back-link';
import { Button } from './button';
import { useLinks } from './links-in-text';
import { MarkdownText, type MarkdownTaps } from './markdown';
import { PlayButton, ReadingSpeed, ReadingTrouble, useReadAloud, type ReadAloud } from './read-aloud';
import { Screen } from './screen';
import { ShareAs, withoutHidden } from './share-as';
import { VoiceOffer } from './voice-offer';

/** Reads this page aloud, with the line it is on marked. */
export function useReading({ statements }: Reading, startsItself = false) {
  const reader = useReadAloud(statements, startsItself, lockScreenTitles.page);
  return { reader, statements };
}

type BarProps = {
  reader: ReadAloud;
  statements: Statement[];
  /** Left out where there is nothing to change. */
  onEdit?: () => void;
  editLabel?: string;
  /** Left out where there is nothing to share. */
  onShare?: () => void;
  /** It stays on top of the page, over what scrolls under it. */
  pinned: boolean;
};

/** Listen, Edit and Share, in the same place on every page about something the player wrote. */
export function ReadBar({ reader, statements, onEdit, editLabel = 'Edit', onShare, pinned }: BarProps) {
  const { state, isOn, stop } = reader;
  const canListen = statements.length > 0 && state !== 'unavailable';
  if (!canListen && !onEdit && !onShare) return null;
  return (
    <View style={[styles.bar, pinned && styles.pinned]}>
      {canListen && (
        <View style={styles.button}>
          <PlayButton reader={reader} label="Listen" />
        </View>
      )}
      {canListen && isOn && (
        <View style={styles.button}>
          <Button label="Stop" kind="quiet" onPress={stop} />
        </View>
      )}
      {onEdit && (
        <View style={styles.button}>
          <Button
            label={editLabel}
            kind="quiet"
            onPress={() => {
              stop();
              onEdit();
            }}
          />
        </View>
      )}
      {/* Stop takes its place while something is read, so the bar stays on one line. */}
      {onShare && !isOn && (
        <View style={styles.button}>
          <Button label="Share" kind="quiet" onPress={onShare} />
        </View>
      )}
    </View>
  );
}

/** What comes under the bar once Listen was tapped: the speed, or the question about a better voice. */
export function ReadingHelp({ reader }: { reader: ReadAloud }) {
  if (reader.isAsking) return <VoiceOffer />;
  return (
    <>
      {reader.isOn && <ReadingSpeed reader={reader} />}
      {reader.isOn && <AppText variant="small">Tap a line to hear it from there.</AppText>}
      <ReadingTrouble reader={reader} />
    </>
  );
}

type PassagesProps = {
  passages: Passage[];
  reader: ReadAloud;
  statements: Statement[];
  /** The game it is about, whose notes, characters and places its links go to. */
  gameId?: string;
  /** What a tap on a link does instead of opening its page. */
  links?: MarkdownTaps;
};

/** Every word the player wrote, never cut short. */
export function Passages({ passages, reader, statements, gameId = '', links: own }: PassagesProps) {
  const links = { ...useLinks(gameId), ...own };
  const now = reader.isOn ? statements[reader.index]?.id : undefined;
  const readFrom = ({ id }: Line) => {
    const at = statements.findIndex((statement) => statement.id === id);
    if (at >= 0) reader.playFrom(at);
  };
  return passages.map(({ id, label, text, lines, isCode }) => (
    <View key={id}>
      {label && (
        <AppText variant="small" accessibilityRole="header">
          {label}
        </AppText>
      )}
      <MarkdownText
        {...links}
        text={text}
        lines={lines}
        now={now}
        onSentence={reader.isOn ? readFrom : undefined}
        isCode={isCode}
        isLarge={isCode}
      />
    </View>
  ));
}

type PageProps = PropsWithChildren<{
  /** The game it belongs to, or whatever else says where the player is. */
  title: string;
  heading?: ReactNode;
  reading: ReturnType<typeof useReading>;
  onBack: () => void;
  onEdit?: () => void;
  editLabel?: string;
  /** What Share makes a file of: always without the hidden parts, also while they show. Null when it is hidden. */
  file?: SharedDocument | null;
  /** Something about it is hidden, so the file won't have all of it. */
  leavesOut?: boolean;
  wide?: boolean;
}>;

/** A page to read. Listen, Edit and Share stay in sight while a long text scrolls. */
export function ReadingPage({
  title,
  heading,
  reading,
  onBack,
  onEdit,
  editLabel,
  file,
  leavesOut,
  wide,
  children,
}: PageProps) {
  const [isSharing, setIsSharing] = useState(false);
  const canShare = file === null || (file && file.sections.length > 0);
  return (
    <Screen
      wide={wide}
      top={
        <>
          <BackLink onPress={onBack} />
          {heading ?? (
            <AppText variant="small" numberOfLines={1}>
              {title}
            </AppText>
          )}
        </>
      }
      tabs={(pinned) => (
        <ReadBar
          {...reading}
          onEdit={onEdit}
          editLabel={editLabel}
          onShare={canShare ? () => setIsSharing(true) : undefined}
          pinned={pinned}
        />
      )}>
      {isSharing && canShare && (
        <ShareAs
          document={file}
          note={leavesOut ? withoutHidden : undefined}
          onClose={() => setIsSharing(false)}
        />
      )}
      <ReadingHelp reader={reading.reader} />
      {children}
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pinned: { paddingVertical: space.sm },
  // As wide as its words at least, or Listen breaks in two on a closed iPhone Duo.
  button: { flexGrow: 1 },
});
