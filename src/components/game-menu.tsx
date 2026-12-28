import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import type { Game } from '@/domain/game';
import { canDictate } from '@/state/dictation';
import { useCollections, useJournal, useOpenSessions } from '@/state/journal-provider';
import { borderWidth, edges, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from './app-text';
import { CollectionsMenu } from './collections-menu';
import { useEndSession } from './end-session';
import { writeEntry } from './entries';
import { openGame } from './game-card';
import { startMemo } from './memo-button';
import { Menu } from './menu';
import { MicIcon } from './mic-icon';
import { startSession } from './session-button';
import { openRecap } from './session-list';
import { sessionWords } from './session-words';
import { MarkChoices, StatusChoices, useMarkChange, useStatusChange } from './status-menu';
import { useUndo } from './undo';
import { openMonths, sendToFriend } from './world-links';

/**
 * The actions for a game in a list. Show `menu` on the page and call `open` from each game. On a page
 * about one `year`, its months come first. `onSelect` starts picking several games, with this one picked.
 */
export function useGameMenu({ year, onSelect }: { year?: number; onSelect?: (id: string) => void } = {}) {
  const { games, many } = useJournal();
  const collections = useCollections();
  const offerUndo = useUndo();
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const changeStatus = useStatusChange();
  const { toggleFavorite, toggleQueued } = useMarkChange();
  const endSession = useEndSession();
  const open = useOpenSessions();
  const [game, setGame] = useState<Game | null>(null);
  /** Let's play! is in sight where the menu was opened. */
  const [hasPlay, setHasPlay] = useState(false);
  /** The one whose collections are open. */
  const [filing, setFiling] = useState<Game | null>(null);
  const [failed, setFailed] = useState(false);

  async function change(message: string, save: () => Promise<unknown>, undo: () => Promise<unknown>) {
    try {
      await save();
      offerUndo(message, undo);
    } catch {
      setFailed(true);
    }
  }

  async function collect({ id, title }: Game, changes: ReadonlyMap<string, boolean>) {
    try {
      offerUndo(`Changed collections for ${title}`, await many.collect([id], changes));
    } catch {
      setFailed(true);
    }
  }

  function itemsFor(shown: Game) {
    const { id, title, archivedAt } = shown;
    const archived = Boolean(archivedAt);
    const months = { label: 'Months played', onPress: () => openMonths(id, year) };
    return [
      ...(year ? [months] : []),
      { label: 'Open', onPress: () => openGame(id) },
      { label: 'Recap', onPress: () => openRecap(id) },
      { label: '+ Note', onPress: () => writeEntry({ id, kind: 'note' }) },
      { label: '+ To-do', onPress: () => writeEntry({ id, kind: 'todo' }) },
      ...(hasPlay
        ? []
        : open?.includes(id)
          ? [{ label: sessionWords.end, onPress: () => void endSession(id) }]
          : [{ label: sessionWords.start, onPress: () => startSession(id) }]),
      ...(onSelect ? [{ label: 'Select', onPress: () => onSelect(id) }] : []),
      { label: 'Collections', onPress: () => setFiling(shown) },
      { label: 'Share', onPress: () => sendToFriend(id) },
      ...(year ? [] : [months]),
      {
        label: archived ? 'Bring back' : 'Archive',
        onPress: () =>
          change(
            archived ? `Brought back ${title}` : `Archived ${title}`,
            () => games.setStatus(id, { archived: !archived }),
            () => games.setStatus(id, { archived }),
          ),
      },
      {
        label: 'Delete',
        onPress: () =>
          change(
            `Deleted ${title}`,
            () => games.remove(id),
            () => games.restore(id),
          ),
      },
    ];
  }

  function choicesFor(shown: Game) {
    const { id, title, favorite, playState, queuePosition } = shown;
    const close = () => setGame(null);
    return (
      <>
        <StatusChoices
          value={playState}
          onChange={(next) => {
            close();
            changeStatus(shown, next).catch(() => setFailed(true));
          }}
        />
        <MarkChoices
          favorite={favorite}
          queued={queuePosition !== null}
          onFavorite={() => {
            close();
            toggleFavorite(shown).catch(() => setFailed(true));
          }}
          onQueue={() => {
            close();
            toggleQueued(shown).catch(() => setFailed(true));
          }}>
          {canDictate && (
            // Fills what is left of the row, or a row of its own when the words are large.
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Voice memo for ${title}`}
              onPress={() => {
                close();
                startMemo(id);
              }}
              style={({ pressed }) => [styles.memo, pressed && styles.pressed]}>
              <MicIcon color={colors.onAccent} />
              <AppText variant="small" tone="onAccent">
                Memo
              </AppText>
            </Pressable>
          )}
        </MarkChoices>
      </>
    );
  }

  return {
    open: (next: Game) => {
      setFailed(false);
      setHasPlay(false);
      setGame(next);
    },
    /** The same, from a place that has the button for a session itself. */
    openBesidePlay: (next: Game) => {
      setFailed(false);
      setHasPlay(true);
      setGame(next);
    },
    failed,
    menu: (
      <>
        {game && (
          <Menu title={game.title} items={itemsFor(game)} onClose={() => setGame(null)}>
            {choicesFor(game)}
          </Menu>
        )}
        {filing && (
          <CollectionsMenu
            games={[filing]}
            collections={collections ?? []}
            onClose={() => setFiling(null)}
            onNew={() => router.push({ pathname: '/collection', params: { games: filing.id } })}
            onSave={(changes) => void collect(filing, changes)}
          />
        )}
      </>
    ),
  };
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    memo: {
      flexGrow: 1,
      minHeight: 38,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      paddingHorizontal: space.md,
      borderWidth,
      ...edges(theme, 'raised', theme.colors.line),
      backgroundColor: theme.colors.accent,
    },
    pressed: { opacity: 0.6 },
  });
