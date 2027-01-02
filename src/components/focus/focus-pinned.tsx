/** What the player pinned in this game, as cards to read from a distance. A tap makes one larger. */

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { wordsOf, type Entry } from '@/domain/journal/entry';
import { toWords } from '@/domain/writing/markdown';
import { useEntries, useRevealed } from '@/state/records';
import { borderWidth, space, useStyles, type Theme } from '@/theme';

import { AppText, InsideWindow } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { useEntryActions } from '@/components/journal/entry-actions';
import { EntryTools } from '@/components/journal/entries';
import { openRead } from '@/components/journal/game-routes';
import { HiddenNotice } from '@/components/journal/spoilers';
import { buttonRow } from '@/components/session/session-button';

import { LargeText } from './large-text';
import { Sleeps, useIsResting } from './rest';

/** One card by itself. What is hidden in it only shows when the player asks. */
function LargeCard({ entry: saved, all, onClose }: { entry: Entry; all: Entry[]; onClose: () => void }) {
  const styles = useStyles(makeStyles);
  const isResting = useIsResting();
  const revealed = useRevealed('entry', saved);
  const { toggle, toggleStep, orderSteps, count, remove, failed } = useEntryActions(all);
  const entry = revealed.record;
  if (!entry) return null;
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <InsideWindow value={true}>
        <View style={styles.card}>
          <LargeText accessibilityRole="header">{wordsOf(entry)}</LargeText>
          {entry.details && <LargeText most="usual">{toWords(entry.details)}</LargeText>}
          {entry.place && <AppText variant="small">{entry.place}</AppText>}
          {failed && <AppText tone="danger">That didn&apos;t save. Try again.</AppText>}
          <EntryTools
            entry={entry}
            onToggle={() => void toggle(entry)}
            onCount={(amount) => void count(entry, amount)}
            onStep={(step) => void toggleStep(step)}
            onOrder={(order, moved) => void orderSteps(entry, order, moved)}
            onRemoveStep={(step) => void remove(step)}
          />
        </View>
      </InsideWindow>
      <HiddenNotice kind="entry" record={saved} revealed={revealed} />
      {!isResting && (
        <View style={buttonRow}>
          <View style={styles.half}>
            <Button label="All pinned" onPress={onClose} />
          </View>
          <View style={styles.half}>
            <Button
              label="Open"
              kind="quiet"
              onPress={() => openRead({ id: saved.gameId, entry: saved.id })}
            />
          </View>
        </View>
      )}
    </ScrollView>
  );
}

/** The Pinned tab. */
export function PinnedPane({ gameId }: { gameId: string }) {
  const styles = useStyles(makeStyles);
  const entries = useEntries(gameId);
  const [opened, setOpened] = useState<string | null>(null);
  if (!entries) return null;
  const pinned = entries.filter((entry) => entry.pinned && !entry.doneAt);
  const large = pinned.find(({ id }) => id === opened);
  if (large) return <LargeCard key={large.id} entry={large} all={entries} onClose={() => setOpened(null)} />;
  return (
    <ScrollView contentContainerStyle={styles.page}>
      {pinned.length === 0 && (
        <LargeText most="usual" tone="onBackgroundMuted">
          Nothing pinned yet. The three dots of a note have Pin.
        </LargeText>
      )}
      {pinned.map((entry) => {
        const words = wordsOf(entry);
        return (
          <Sleeps key={entry.id}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={words}
              accessibilityHint="Shows it larger"
              onPress={() => setOpened(entry.id)}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
              <InsideWindow value={true}>
                <LargeText most={entry.discoveryType === 'code' ? 'largest' : 'usual'} numberOfLines={6}>
                  {words}
                </LargeText>
                {entry.details && (
                  <AppText variant="small" numberOfLines={2}>
                    {toWords(entry.details)}
                  </AppText>
                )}
              </InsideWindow>
            </Pressable>
          </Sleeps>
        );
      })}
    </ScrollView>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    page: { flexGrow: 1, gap: space.md, padding: space.md },
    card: {
      gap: space.sm,
      padding: space.md,
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surface,
    },
    half: { flexGrow: 1, flexBasis: '40%' },
    pressed: { opacity: 0.6 },
  });
