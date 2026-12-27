import { useState } from "react";
import { Pressable, StyleSheet } from "react-native";

import type { Game } from "@/domain/game";
import { canDictate } from "@/state/dictation";
import {
  useGames,
  useJournal,
  useOpenSessions,
} from "@/state/journal-provider";
import {
  borderWidth,
  edges,
  space,
  useStyles,
  useTheme,
  type Theme,
} from "@/theme";

import { AppText } from "./app-text";
import { Chip, Chips } from "./chip";
import { useEndSession } from "./end-session";
import { writeEntry } from "./entries";
import { openGame } from "./game-card";
import { startMemo } from "./memo-button";
import { Menu } from "./menu";
import { MicIcon } from "./mic-icon";
import { startSession } from "./session-button";
import { openRecap } from "./session-list";
import { sessionWords } from "./session-words";
import { StatusChoices, useStatusChange } from "./status-menu";
import { StatusTag } from "./status-tag";
import { useUndo } from "./undo";
import { openMonths, sendToFriend } from "./world-links";

/**
 * The actions for a game in a list. Show `menu` on the page and call `open` from each game. On a page
 * about one `year`, its months come first.
 */
export function useGameMenu({ year }: { year?: number } = {}) {
  const { games } = useJournal();
  const offerUndo = useUndo();
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const changeStatus = useStatusChange();
  const endSession = useEndSession();
  const open = useOpenSessions();
  // Taking a game out and back again keeps its place in line.
  const queueNow = (useGames() ?? [])
    .filter(({ queuePosition }) => queuePosition !== null)
    .sort((a, b) => (a.queuePosition ?? 0) - (b.queuePosition ?? 0))
    .map(({ id }) => id);
  const [game, setGame] = useState<Game | null>(null);
  const [failed, setFailed] = useState(false);

  async function change(
    message: string,
    save: () => Promise<unknown>,
    undo: () => Promise<unknown>,
  ) {
    try {
      await save();
      offerUndo(message, undo);
    } catch {
      setFailed(true);
    }
  }

  function itemsFor({ id, title, archivedAt }: Game) {
    const archived = Boolean(archivedAt);
    const months = {
      label: "Months played",
      onPress: () => openMonths(id, year),
    };
    return [
      ...(year ? [months] : []),
      { label: "Open", onPress: () => openGame(id) },
      { label: "Recap", onPress: () => openRecap(id) },
      { label: "+ Note", onPress: () => writeEntry({ id, kind: "note" }) },
      { label: "+ To-do", onPress: () => writeEntry({ id, kind: "todo" }) },
      open?.includes(id)
        ? { label: sessionWords.end, onPress: () => void endSession(id) }
        : { label: sessionWords.start, onPress: () => startSession(id) },
      { label: "Share", onPress: () => sendToFriend(id) },
      ...(year ? [] : [months]),
      {
        label: archived ? "Bring back" : "Archive",
        onPress: () =>
          change(
            archived ? `Brought back ${title}` : `Archived ${title}`,
            () => games.setStatus(id, { archived: !archived }),
            () => games.setStatus(id, { archived }),
          ),
      },
      {
        label: "Delete",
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
    const { id, title, favorite, playState } = shown;
    const queued = shown.queuePosition !== null;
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
        <Chips>
          <Chip
            role="checkbox"
            label="Favorite"
            mark={<StatusTag state="favorite" size={20} />}
            selected={favorite}
            onPress={() => {
              close();
              void change(
                favorite
                  ? `Removed ${title} from favorites`
                  : `Added ${title} to favorites`,
                () => games.setStatus(id, { favorite: !favorite }),
                () => games.setStatus(id, { favorite }),
              );
            }}
          />
          <Chip
            role="checkbox"
            label="Up next"
            mark={<StatusTag state="upNext" size={20} />}
            selected={queued}
            onPress={() => {
              close();
              void change(
                queued
                  ? `Took ${title} out of Up next`
                  : `Added ${title} to Up next`,
                () => games.setQueued(id, !queued),
                () =>
                  queued
                    ? games.saveQueue(queueNow)
                    : games.setQueued(id, false),
              );
            }}
          />
          {canDictate && (
            // Fills what is left of the row, or a row of its own when the words are large.
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Voice memo for ${title}`}
              onPress={() => {
                close();
                startMemo(id);
              }}
              style={({ pressed }) => [styles.memo, pressed && styles.pressed]}
            >
              <MicIcon color={colors.onAccent} />
              <AppText variant="small" tone="onAccent">
                Memo
              </AppText>
            </Pressable>
          )}
        </Chips>
      </>
    );
  }

  return {
    open: (next: Game) => {
      setFailed(false);
      setGame(next);
    },
    failed,
    menu: game && (
      <Menu
        title={game.title}
        items={itemsFor(game)}
        onClose={() => setGame(null)}
      >
        {choicesFor(game)}
      </Menu>
    ),
  };
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    memo: {
      flexGrow: 1,
      minHeight: 38,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: space.sm,
      paddingHorizontal: space.md,
      borderWidth,
      ...edges(theme, "raised", theme.colors.line),
      backgroundColor: theme.colors.accent,
    },
    pressed: { opacity: 0.6 },
  });
