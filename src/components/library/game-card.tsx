/** A game in a list: as a cover (`GameCard`) or as a line (`GameRow`). */

import { router } from "expo-router";
import {
  Pressable,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
} from "react-native";

import { describeDay } from "@/domain/basics/dates";
import type { Game } from "@/domain/games/game";
import { stateOf } from "@/domain/games/kinds";
import { shortPlatform } from "@/domain/games/platform";
import { describeStars, starsOf } from "@/domain/games/score";
import { describePlayTime } from "@/domain/sessions/session";
import { useCoverGlow } from "@/state/preferences";
import { borderWidth, space, useStyles, useTheme, type Theme } from "@/theme";
import { useLargeText } from "@/theme/layout";

import { AppText, InsideWindow } from "@/components/ui/app-text";
import { Cover } from "@/components/pictures/cover";
import { CheckBox } from "@/components/ui/check-row";
import { holdMs } from "@/components/touch/feel";
import { CornerCheck, useSelecting } from "./selecting";
import { SlidingText } from "@/components/ui/sliding-text";
import {
  CoverRating,
  SmallStars,
  starStripHeight,
  useSayRating,
} from "./stars";
import { StatusTag } from "./status-tag";

/** `from` a box, its page fades in over the open case, and has Back where Open was. */
export const openGame = (id: string, from?: "box") =>
  router.push({ pathname: "/game/[id]", params: { id, from } });

/** Tells two games with the same title apart, and says where each one stands. */
export function describeGame(game: Game): string {
  const facts = [
    game.platform,
    game.region,
    game.releaseYear,
    game.playState !== "notStarted" && stateOf(game),
  ].filter(Boolean);
  return facts.length > 0
    ? facts.join(" · ")
    : `Added ${describeDay(game.createdAt).toLowerCase()}`;
}

export const menuActions = [{ name: "menu", label: "More actions" }];

/**
 * The color of its play state. Haven't started has none, and neither has any game with the glow off, or
 * while games are being picked, so that only what is picked stands out.
 */
function useGlow({ id, playState }: Game) {
  const { status } = useTheme();
  const glows = useCoverGlow();
  const isPicking = useSelecting(id) !== null;
  return glows && !isPicking && playState !== "notStarted"
    ? status[playState].fill
    : null;
}

/** The cover in the light of its play state. */
function GlowingCover({
  game,
  tag,
  pressed,
  isPicked,
}: {
  game: Game;
  tag: boolean;
  pressed: boolean;
  /** Left out unless games are being picked. */
  isPicked?: boolean;
}) {
  const { dark, colors } = useTheme();
  const { playState, rating } = game;
  const isPicking = isPicked !== undefined;
  const fill = useGlow(game);
  return (
    <View
      style={{
        backgroundColor: colors.background,
        // Brighter under a finger. 8c is 55%.
        boxShadow: isPicked
          ? `0 0 0 4px ${colors.accent}`
          : !fill
            ? undefined
            : pressed
              ? `0 0 ${dark ? "16px 3px" : "14px 4px"} ${fill}`
              : `0 0 12px 1px ${fill}8c`,
      }}
    >
      <Cover
        game={game}
        outline={isPicked ? colors.accent : (fill ?? undefined)}
      />
      {rating && <CoverRating rating={rating} />}
      {tag && (
        <View
          style={{
            position: "absolute",
            left: 0,
            bottom: rating ? starStripHeight : 0,
          }}
        >
          <StatusTag state={playState} />
        </View>
      )}
      {isPicking && <CornerCheck checked={isPicked} />}
    </View>
  );
}

/** Holding a game picks it up, and holding it still opens its menu. VoiceOver has actions for both. */
type Holding = {
  onMenu: () => void;
  onHold: () => void;
  moves: { label: string; onPress: () => void }[];
};

export const actionsFor = ({ onMenu, moves }: Holding) => ({
  accessibilityActions: [
    ...menuActions,
    ...moves.map(({ label }) => ({ name: label, label })),
  ],
  onAccessibilityAction: ({
    nativeEvent: { actionName },
  }: AccessibilityActionEvent) =>
    (moves.find(({ label }) => label === actionName)?.onPress ?? onMenu)(),
});

type Props = {
  game: Game;
  titleLines: number;
  /** Another game has the same title, so the system is named too. */
  shared: boolean;
  /** Its shelf already says how far along it is. */
  onShelf?: boolean;
} & Holding;

/**
 * Such as "PS2 - 1995" on one line, or only the year when both don't fit. The year then wraps to a
 * second line, and only the last line is in sight. So nothing is measured, at any size of text.
 */
function SystemAndYear({
  system,
  year,
}: {
  system: string | null;
  year: number | null;
}) {
  if (year === null || !system) {
    return (
      (year ?? system) !== null && (
        <AppText variant="small" numberOfLines={1}>
          {year ?? system}
        </AppText>
      )
    );
  }
  return (
    <View style={{ overflow: "hidden" }}>
      <AppText variant="small" numberOfLines={1} style={{ opacity: 0 }}>
        {"\u00a0"}
      </AppText>
      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          flexDirection: "row",
          flexWrap: "wrap",
        }}
      >
        <AppText variant="small" numberOfLines={1}>
          {system}
        </AppText>
        <AppText variant="small" style={{ marginHorizontal: 3 }}>
          -
        </AppText>
        <AppText variant="small" numberOfLines={1}>
          {year}
        </AppText>
      </View>
    </View>
  );
}

/** A game as its cover, with a line under it. */
export function GameCard({
  game,
  titleLines,
  shared,
  onShelf,
  ...holding
}: Props) {
  const { caption } = useTheme();
  const say = useSayRating();
  const selecting = useSelecting(game.id);
  const system = game.platform && shortPlatform(game.platform);
  // A shared title names the system first, because the line under it may have no room for one.
  const title = shared && system ? `${system} · ${game.title}` : game.title;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        game.title,
        describeGame(game),
        game.rating && say(game.rating),
      ]
        .filter(Boolean)
        .join(", ")}
      accessibilityHint={selecting ? undefined : "Opens this game"}
      {...(!selecting && actionsFor(holding))}
      onPress={() => openGame(game.id)}
      onLongPress={selecting ? undefined : holding.onHold}
      delayLongPress={holdMs}
      {...selecting?.props}
      style={{ gap: space.sm }}
    >
      {({ pressed }) => (
        <>
          <GlowingCover
            game={game}
            tag={!onShelf}
            pressed={pressed}
            isPicked={selecting?.isPicked}
          />
          <View>
            <SlidingText
              textStyle={caption}
              lines={titleLines}
              touched={pressed}
            >
              {title}
            </SlidingText>
            <SystemAndYear
              system={shared ? null : system}
              year={game.releaseYear}
            />
          </View>
        </>
      )}
    </Pressable>
  );
}

/** Such as "PS2 - 1995", as under a cover. */
const systemAndYear = ({ platform, releaseYear }: Game) =>
  [platform && shortPlatform(platform), releaseYear]
    .filter(Boolean)
    .join(" - ");

/** One game of the list view. The facts are always in the same places, so a long list reads at a glance. */
export function GameRow({
  game,
  holds,
  ...holding
}: { game: Game; holds?: boolean } & Holding) {
  const styles = useStyles(makeStyles);
  const isLarge = useLargeText();
  const fill = useGlow(game);
  const selecting = useSelecting(game.id);
  const isStill = holds || selecting !== null;
  const progress =
    game.overall !== null && !game.hidesProgress && `${game.overall}%`;
  const time =
    game.playMinutes > 0 && describePlayTime(roughMinutes(game.playMinutes));
  const lastPlayed = game.lastPlayedAt && describeDay(game.lastPlayedAt);
  const said = [
    game.title,
    game.favorite && "Favorite",
    stateOf(game),
    [game.platform, game.region, game.releaseYear].filter(Boolean).join(" · "),
    game.rating && describeStars(game.rating),
    progress && `${progress} done`,
    time && `${time} played`,
    lastPlayed && `last played ${lastPlayed.toLowerCase()}`,
  ];
  const where = [stateOf(game), systemAndYear(game), progress]
    .filter(Boolean)
    .join(" · ");
  const played = [time, lastPlayed].filter(Boolean).join(" · ");
  return (
    <InsideWindow value={true}>
      {/* Fainter than around a cover, because the lines are close together. 59 is 35%. */}
      <View
        style={[
          styles.row,
          fill && { borderColor: fill, boxShadow: `0 0 7px ${fill}59` },
          selecting?.isPicked && styles.picked,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={said.filter(Boolean).join(", ")}
          accessibilityHint={selecting ? undefined : "Opens this game"}
          {...(!selecting && actionsFor(holding))}
          onPress={() => openGame(game.id)}
          onLongPress={selecting ? undefined : holding.onHold}
          delayLongPress={holdMs}
          {...selecting?.props}
          style={({ pressed }) => [styles.open, pressed && styles.pressed]}
        >
          {({ pressed }) => (
            <>
              {selecting && <CheckBox checked={selecting.isPicked} />}
              <View style={styles.cover}>
                <Cover game={game} />
                {/* Beside the state it would take the room of the year. */}
                {game.favorite && (
                  <View style={styles.favorite}>
                    <StatusTag state="favorite" size={20} />
                  </View>
                )}
              </View>
              <View style={styles.facts}>
                <SlidingText
                  bold
                  lines={isLarge ? 2 : 1}
                  stillLines={2}
                  touched={pressed}
                  holds={isStill}
                >
                  {game.title}
                </SlidingText>
                <View style={styles.about}>
                  <StatusTag state={game.playState} size={20} />
                  <SlidingText
                    variant="small"
                    tone="text"
                    holds={isStill}
                    style={styles.words}
                  >
                    {where}
                  </SlidingText>
                </View>
                {(game.rating || played !== "") && (
                  <View style={styles.about}>
                    {game.rating && <SmallStars value={starsOf(game.rating)} />}
                    {played !== "" && (
                      <SlidingText
                        variant="small"
                        holds={isStill}
                        style={styles.words}
                      >
                        {played}
                      </SlidingText>
                    )}
                  </View>
                )}
              </View>
            </>
          )}
        </Pressable>
        {!selecting && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`More actions for ${game.title}`}
            onPress={holding.onMenu}
            style={({ pressed }) => [styles.more, pressed && styles.pressed]}
          >
            <AppText variant="control">...</AppText>
          </Pressable>
        )}
      </View>
    </InsideWindow>
  );
}

/** Minutes say nothing once there are hours of it. Rounded down, as the game's page has 11 h 47 min. */
const roughMinutes = (minutes: number) =>
  minutes < 60 ? minutes : Math.floor(minutes / 60) * 60;

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      flex: 1,
      flexDirection: "row",
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surface,
    },
    open: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      padding: 6,
    },
    cover: { width: 50 },
    favorite: { position: "absolute", right: 0, bottom: 0 },
    facts: { flex: 1, gap: 3 },
    picked: {
      borderColor: colors.accent,
      boxShadow: `0 0 0 2px ${colors.accent}`,
    },
    about: { flexDirection: "row", alignItems: "center", gap: 6 },
    words: { flexShrink: 1 },
    more: { width: 44, alignItems: "center", justifyContent: "center" },
    pressed: { opacity: 0.6 },
  });
