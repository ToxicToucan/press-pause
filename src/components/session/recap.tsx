/** The lines of a recap: what you did, and where you were going. */

import { router } from 'expo-router';
import { Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeDay } from '@/domain/basics/dates';
import type { Entry } from '@/domain/journal/entry';
import { didLabel, goingLabel, type Going } from '@/domain/sessions/going';
import { didSections, type RecapLine, type RecapSection } from '@/domain/sessions/recap';
import { useJournal } from '@/state/journal-context';
import { useEntries } from '@/state/records';
import { useToday } from '@/state/today';
import { borderWidth, space, useStyles, useTheme, type Theme } from '@/theme';
import { AppText } from '@/components/ui/app-text';
import { CheckRow } from '@/components/ui/check-row';
import { useEntryActions } from '@/components/journal/entry-actions';
import { TabGlyph } from '@/components/tabs/tab-box';
import { useUndo } from '@/components/ui/undo';
import { openRead, updateGoing } from '@/components/journal/game-routes';

import { GoingPicker, openTodosOf } from './going-field';

/** Where a line was written. What was said on the page for updating is changed there too. */
export const openSource = (gameId: string, { kind, id }: RecapLine['source']) =>
  kind === 'going' ? updateGoing(gameId) : openRead({ id: gameId, [kind]: id });

type PartProps = {
  is: 'did' | 'going';
  label?: string;
  note?: string;
  children: ReactNode;
};

/**
 * One half of where a game was left. A check mark is always what the player did, and an arrow in a box
 * of its own is always where they were going, so the two can't be mixed up.
 */
function Part({ is, label, note, children }: PartProps) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const isGoing = is === 'going';
  const tone = isGoing ? 'accent' : 'textMuted';
  return (
    <View style={isGoing && styles.going}>
      <View style={styles.head}>
        <TabGlyph name={isGoing ? 'forward' : 'done'} color={colors[tone]} />
        <AppText variant="label" accessibilityRole="header" tone={tone} style={styles.words}>
          {label ?? (isGoing ? goingLabel : didLabel)}
        </AppText>
        {note && <AppText variant="small">{note}</AppText>}
      </View>
      {children}
    </View>
  );
}

type Props = {
  gameId: string;
  sections: RecapSection[];
  going: Going | null;
  /** When they did it, where the page doesn't say so already. */
  when?: string;
};

/** What the player wrote last time, each line a way back to where they wrote it. */
export function RecapLines({ gameId, sections, going, when }: Props) {
  const entries = useEntries(gameId) ?? [];
  const { failed, toggle } = useEntryActions(entries);
  // Where to go next comes first, because that is what someone opens the game for. Then what happened, and
  // the rest under its own headings.
  const did = sections.filter(({ id }) => didSections.includes(id));
  const next = sections.find(({ id }) => id === 'next');
  const rest = sections.filter((section) => !did.includes(section) && section !== next);
  const tick = ({ source }: RecapLine) => {
    const entry = entries.find(({ id }) => id === source.id);
    if (entry) void toggle(entry);
  };
  return (
    <>
      {next && (
        <Part is="going">
          {next.lines.map((line) =>
            going?.todo?.kind === 'todo' ? (
              <CheckRow
                key={line.id}
                label={line.text}
                about={line.count}
                checked={false}
                onPress={() => tick(line)}
              />
            ) : (
              <Line key={line.id} gameId={gameId} line={line} />
            ),
          )}
        </Part>
      )}
      {!next && going?.todo?.doneAt && <WhereNext gameId={gameId} entries={entries} />}
      {did.length > 0 && (
        <Part is="did" note={when}>
          {did.map((section) =>
            section.id === 'finished' ? (
              <Fragment key={section.id}>
                <Heading text={section.label} />
                {section.lines.map((line) => (
                  <CheckRow key={line.id} label={line.text} checked onPress={() => tick(line)} />
                ))}
              </Fragment>
            ) : (
              // The title of this half says it for what happened.
              <Section key={section.id} gameId={gameId} section={section} isPlain={section.id === 'notes'} />
            ),
          )}
        </Part>
      )}
      {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
      {rest.map((section) => (
        <Section key={section.id} gameId={gameId} section={section} />
      ))}
    </>
  );
}

/** Once the to-do they were going to is done. Nothing has to be picked. */
function WhereNext({ gameId, entries }: { gameId: string; entries: Entry[] }) {
  const { goings } = useJournal();
  const offer = useUndo();
  const todos = openTodosOf(entries);
  const go = async (todoId: string | null) => {
    try {
      const id = await goings.set(gameId, { text: null, todoId });
      offer('Updated where you’re going', () => goings.takeBack(id));
    } catch {
      offer("That didn't save", () => go(todoId), 'Try again');
    }
  };
  return (
    <Part is="going" label="Where to next?">
      <GoingPicker todos={todos} picked={null} onPick={(todoId) => void go(todoId)} />
      {todos.length === 0 && <AppText tone="textMuted">Nothing picked yet.</AppText>}
    </Part>
  );
}

const Heading = ({ text }: { text: string }) => (
  <AppText variant="small" accessibilityRole="header">
    {text}
  </AppText>
);

type SectionProps = {
  gameId: string;
  section: RecapSection;
  isPlain?: boolean;
};

/** A heading with its lines, such as "Notes". */
function Section({ gameId, section, isPlain }: SectionProps) {
  const styles = useStyles(makeStyles);
  return (
    <View>
      {!isPlain && <Heading text={section.label} />}
      {section.lines.map((line) => (
        <Line key={line.id} gameId={gameId} line={line} />
      ))}
      {section.more > 0 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate({ pathname: '/game/[id]', params: { id: gameId } })}
          style={styles.line}>
          <AppText tone="link">{`See ${section.more} more`}</AppText>
        </Pressable>
      )}
    </View>
  );
}

/** One line of the recap. A tap opens what it is about. */
function Line({ gameId, line }: { gameId: string; line: RecapLine }) {
  const now = useToday();
  const styles = useStyles(makeStyles);
  const day = line.source.kind === 'entry' ? describeDay(line.at, now) : null;
  const about = [line.count, day].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[line.text, line.count, day && `Written ${day}`].filter(Boolean).join('. ')}
      accessibilityHint="Opens it"
      onPress={() => openSource(gameId, line.source)}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
      <AppText>{line.text}</AppText>
      {about !== '' && <AppText variant="small">{about}</AppText>}
    </Pressable>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    going: {
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderWidth,
      borderColor: colors.accent,
      backgroundColor: colors.box,
    },
    head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    words: { flex: 1 },
    line: {
      minHeight: 44,
      justifyContent: 'center',
      paddingVertical: space.xs,
    },
    pressed: { opacity: 0.6 },
  });
