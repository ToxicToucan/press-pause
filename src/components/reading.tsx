import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Statement } from '@/domain/narration';
import type { Line, Passage, Reading } from '@/domain/reading';
import { lockScreenTitles } from '@/state/lock-screen';
import { space, useStyles, type Theme } from '@/theme';

import { AppText } from './app-text';
import { BackLink } from './back-link';
import { Button } from './button';
import { PlayButton, ReadingSpeed, ReadingTrouble, useReadAloud, type ReadAloud } from './read-aloud';
import { Screen } from './screen';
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
  /** It stays on top of the page, over what scrolls under it. */
  pinned: boolean;
};

/** Listen and Edit, in the same place on every page about something the player wrote. */
export function ReadBar({ reader, statements, onEdit, editLabel = 'Edit', pinned }: BarProps) {
  const { state, isOn, stop } = reader;
  const canListen = statements.length > 0 && state !== 'unavailable';
  if (!canListen && !onEdit) return null;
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
  /** For a code, which is easier to copy by eye in wide letters. */
  isCode?: boolean;
};

/** Every word the player wrote, never cut short. */
export function Passages({ passages, reader, statements, isCode }: PassagesProps) {
  const makeOwn = useStyles(makeStyles);
  const now = reader.isOn ? statements[reader.index]?.id : undefined;
  const readFrom = ({ id }: Line) => {
    const at = statements.findIndex((statement) => statement.id === id);
    if (at >= 0) reader.playFrom(at);
  };
  return passages.map(({ id, label, lines }) => (
    <View key={id}>
      {label && (
        <AppText variant="small" accessibilityRole="header">
          {label}
        </AppText>
      )}
      <AppText variant={isCode && id === 'text' ? 'cardTitle' : 'body'} accessibilityRole="text" selectable>
        {lines.map((line) => (
          <Text
            key={line.id}
            testID={line.id === now ? 'line-now' : undefined}
            onPress={reader.isOn && line.text ? () => readFrom(line) : undefined}
            style={line.id === now && makeOwn.now}>
            {line.shown}
          </Text>
        ))}
      </AppText>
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
  wide?: boolean;
}>;

/** A page to read. Listen and Edit stay in sight while a long text scrolls. */
export function ReadingPage({
  title,
  heading,
  reading,
  onBack,
  onEdit,
  editLabel,
  wide,
  children,
}: PageProps) {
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
      tabs={(pinned) => <ReadBar {...reading} onEdit={onEdit} editLabel={editLabel} pinned={pinned} />}>
      <ReadingHelp reader={reading.reader} />
      {children}
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pinned: { paddingVertical: space.sm },
  button: { flexGrow: 1, flexBasis: '30%' },
});

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    now: { color: colors.onSelected, backgroundColor: colors.selected },
  });
