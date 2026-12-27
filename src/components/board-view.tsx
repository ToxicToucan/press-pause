import { useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type ViewInstance,
} from "react-native";
import Svg, { Path } from "react-native-svg";

import {
  cardAt,
  cardSize,
  fitBoard,
  moveBoard,
  shapeStrings,
  toBoard,
  toScreen,
  type BoardCard,
  type BoardSpot,
  type BoardView as Where,
  type ShapedString,
} from "@/domain/board";
import {
  colorOf,
  describeConnection,
  stringLabel,
  type Connection,
  type StringColor,
} from "@/domain/connection";
import type { Person } from "@/domain/person";
import type { Size } from "@/domain/picture";
import {
  borderWidth,
  keyDepth,
  keyDown,
  keyUp,
  shadowOffset,
  space,
  useStyles,
  useTheme,
  type Theme,
} from "@/theme";

import { AppText, InsideWindow } from "./app-text";
import { Thumbnail } from "./photo-list";
import { tabIcons } from "./tab-icons";
import type { Bin } from "./trash-bin";

export type ShownCard = BoardCard & { person: Person };

/** Those whose character is still here. What is hidden about them was left out before. */
export const showCards = (cards: BoardCard[], people: Person[]): ShownCard[] =>
  cards.flatMap((card) => {
    const person = people.find(({ id }) => id === card.personId);
    return person ? [{ ...card, person }] : [];
  });

export const inkOf = ({
  colors,
  status,
}: Theme): Record<StringColor, string> => ({
  text: colors.onBackground,
  green: status.playing.fill,
  yellow: status.favorite.fill,
  blue: status.upNext.fill,
  purple: status.beaten.fill,
  red: status.dropped.fill,
});

const dashes = { known: undefined, suspected: "12 8", theory: "3 7" } as const;
/** A line with breaks in it, for what was true once. */
const over = "26 6 6 6";

type StringsProps = {
  strings: ShapedString<Connection>[];
  view: Where;
  box: Size;
  selected?: string | null;
};

function Strings({ strings, view, box, selected }: StringsProps) {
  const ink = inkOf(useTheme());
  const at = (spot: BoardSpot) => {
    const { x, y } = toScreen(view, box, spot);
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  };
  return (
    <Svg width={box.width} height={box.height} style={StyleSheet.absoluteFill}>
      {strings.map(({ connection, from, bend, to }) => {
        const color = ink[colorOf(connection)];
        const angle = Math.atan2(to.y - bend.y, to.x - bend.x);
        const barb = (turn: number) => ({
          x: to.x - Math.cos(angle + turn) * 20,
          y: to.y - Math.sin(angle + turn) * 20,
        });
        return [
          <Path
            key={connection.id}
            d={`M${at(from)}Q${at(bend)} ${at(to)}`}
            stroke={color}
            strokeWidth={connection.id === selected ? 6 : 3}
            strokeDasharray={
              connection.isOver ? over : dashes[connection.certainty]
            }
            fill="none"
          />,
          connection.points && (
            <Path
              key={`${connection.id}/tip`}
              d={`M${at(to)}L${at(barb(0.45))}L${at(barb(-0.45))}Z`}
              fill={color}
            />
          ),
        ];
      })}
    </Svg>
  );
}

/** A portrait and a name. Drawn at one size and scaled as a whole. */
function CardFace({ person, isOn }: { person: Person; isOn: boolean }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const ink = isOn ? colors.onSelected : colors.textMuted;
  return (
    <View
      style={[
        styles.face,
        person.kind === "group" && styles.group,
        isOn && styles.faceOn,
      ]}
    >
      {person.portrait ? (
        <Thumbnail code={person.portrait} size={58} />
      ) : (
        <View style={styles.nobody}>
          <Svg width={44} height={40} viewBox="0 0 11 10">
            {person.kind === "group" ? (
              // Two of them, one behind the other.
              <Path
                fill={ink}
                d="M4 0h3v3h-3zM3 4h5v1h-5zM0 3h3v2h-3zM8 3h3v2h-3zM0 6h11v4h-11z"
              />
            ) : (
              <Path fill={ink} d={tabIcons.person} />
            )}
          </Svg>
        </View>
      )}
      <InsideWindow value={true}>
        <AppText
          variant="small"
          tone={isOn ? "onSelected" : "text"}
          numberOfLines={2}
          // The card can't grow. The list of connections has large text.
          maxFontSizeMultiplier={1}
          style={styles.name}
        >
          {person.name}
        </AppText>
      </InsideWindow>
    </View>
  );
}

const frameOf = (view: Where, box: Size, card: BoardSpot) => {
  const { x, y } = toScreen(view, box, card);
  return {
    left: x - cardSize.width / 2,
    top: y - cardSize.height / 2,
    transform: [{ scale: view.zoom }],
  };
};

/** Moving less than this is still a tap. */
const slack = 8;
/** Half of what a finger needs to hit the small square under a card. */
const reach = 24;
const step = 40;

/** Where the fingers are: their middle, and how far apart two of them are. */
function read({ nativeEvent: { touches } }: GestureResponderEvent) {
  const [a, b = a] = touches;
  return {
    count: touches.length,
    x: (a.pageX + b.pageX) / 2,
    y: (a.pageY + b.pageY) / 2,
    apart: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY),
  };
}
type Fingers = ReturnType<typeof read>;

type Gesture = { fingers: Fingers; view: Where; moved: boolean } & (
  | { kind: "pan" }
  | { kind: "card"; card: ShownCard }
  | { kind: "string"; card: ShownCard }
);
/** What is under the finger now: a card on its way, or the loose end of a string. */
type Held = { kind: "card" | "string"; id: string; at: BoardSpot };

export type Picked = { kind: "card" | "string"; id: string };

type Props = {
  cards: ShownCard[];
  connections: Connection[];
  /** Undefined until it is moved. Then all cards are in view. */
  view: Where | undefined;
  onView: (view: Where) => void;
  onBox: (box: Size) => void;
  picked: Picked | null;
  /** `isLow` is true when it is in the lower half, where a window would cover it. */
  onPick: (picked: Picked | null, isLow: boolean) => void;
  onMove: (personId: string, to: BoardSpot) => Promise<void>;
  /** A card went in the trash bin, which the page draws. */
  onTakeOff: (personId: string) => Promise<unknown>;
  bin: Bin;
  /** A string was drawn from one card to another. */
  onConnect: (from: string, to: string) => void;
  /** The small square under a card was tapped. */
  onStart: (from: string) => void;
};

/** Cards to drag, with strings between them. One finger moves the board, two fingers zoom. */
export function BoardView(props: Props) {
  const {
    cards,
    connections,
    view,
    onView,
    onBox,
    picked,
    onPick,
    onMove,
    onTakeOff,
    bin,
    onConnect,
    onStart,
  } = props;
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const [box, setBox] = useState<Size | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const area = useRef<ViewInstance>(null);
  /** Where the board's corner is on the screen. */
  const corner = useRef({ x: 0, y: 0 });
  const started = useRef<Fingers | null>(null);
  const gesture = useRef<Gesture | null>(null);

  const now = box && (view ?? fitBoard(cards, box));
  const placed =
    held?.kind === "card"
      ? cards.map((card) =>
          card.personId === held.id ? { ...card, ...held.at } : card,
        )
      : cards;
  const strings = shapeStrings(connections, placed);
  const nameOf = (id: string) =>
    cards.find(({ personId }) => personId === id)?.person.name ?? "";

  const inBox = ({ x, y }: BoardSpot) => ({
    x: x - corner.current.x,
    y: y - corner.current.y,
  });

  function begin(event: GestureResponderEvent) {
    if (!box || !now || event.nativeEvent.touches.length === 0) return;
    // A card had this finger first, so it is already a little further.
    const fingers = started.current ?? read(event);
    const base = { fingers, view: now, moved: false };
    const spot = inBox(fingers);
    const square = cards.findLast(({ x, y }) => {
      const at = toScreen(now, box, { x, y: y + cardSize.height / 2 });
      return (
        Math.abs(at.x - spot.x) < reach &&
        Math.abs(at.y - spot.y) < reach * Math.max(0.6, now.zoom)
      );
    });
    const card = cardAt(cards, toBoard(now, box, spot));
    if (fingers.count > 1) gesture.current = { ...base, kind: "pan" };
    else if (square)
      gesture.current = { ...base, kind: "string", card: square };
    else
      gesture.current = card
        ? { ...base, kind: "card", card }
        : { ...base, kind: "pan" };
  }

  function move(event: GestureResponderEvent) {
    if (!box || !now || event.nativeEvent.touches.length === 0) return;
    const fingers = read(event);
    const from = gesture.current;
    // A finger more or less starts over from here, so nothing jumps.
    if (!from || from.fingers.count !== fingers.count) {
      setHeld(null);
      bin.close();
      gesture.current = { kind: "pan", fingers, view: now, moved: true };
      return;
    }
    const [x, y] = [fingers.x - from.fingers.x, fingers.y - from.fingers.y];
    if (!from.moved && fingers.count === 1 && Math.hypot(x, y) < slack) return;
    from.moved = true;
    if (from.kind === "pan") {
      const scale =
        from.fingers.apart > 0 ? fingers.apart / from.fingers.apart : 1;
      onView(
        moveBoard(box, from.view, { x, y, scale, at: inBox(from.fingers) }),
      );
      return;
    }
    const { card } = from;
    if (from.kind === "card") {
      const onDrop = () =>
        void onTakeOff(card.personId).finally(() => setHeld(null));
      bin.follow(fingers, { label: "Take off", onDrop });
    }
    setHeld({
      kind: from.kind,
      id: card.personId,
      at:
        from.kind === "card"
          ? { x: card.x + x / from.view.zoom, y: card.y + y / from.view.zoom }
          : toBoard(from.view, box, inBox(fingers)),
    });
  }

  function end() {
    const from = gesture.current;
    gesture.current = null;
    started.current = null;
    if (from?.kind === "pan" && !from.moved) onPick(null, false);
    if (!held) return;
    if (held.kind === "string") {
      const target = cardAt(cards, held.at);
      setHeld(null);
      if (target && target.personId !== held.id)
        onConnect(held.id, target.personId);
      return;
    }
    if (bin.drop()) return;
    // Stays where it was let go until the saved spot arrives.
    void onMove(held.id, held.at).finally(() => setHeld(null));
  }

  const nudge = (by: { x: number; y: number; scale: number }) => {
    if (box && now) onView(moveBoard(box, now, by));
  };
  const pick = (next: Picked, spot: BoardSpot) =>
    box && now && onPick(next, toScreen(now, box, spot).y > box.height / 2);
  const looseCard =
    held?.kind === "string"
      ? cards.find(({ personId }) => personId === held.id)
      : undefined;

  return (
    <View
      ref={area}
      testID="board"
      style={styles.area}
      onLayout={({ nativeEvent: { layout } }) => {
        const size = { width: layout.width, height: layout.height };
        if (size.width > 0 && size.height > 0) {
          setBox(size);
          onBox(size);
        }
        area.current?.measureInWindow((x, y) => {
          corner.current = { x: x || 0, y: y || 0 };
        });
      }}
      onStartShouldSetResponderCapture={(event) => {
        started.current =
          event.nativeEvent.touches.length > 0 ? read(event) : null;
        // Cards and strings take taps themselves.
        return false;
      }}
      onMoveShouldSetResponderCapture={(event) => {
        const from = started.current;
        if (!from || event.nativeEvent.touches.length === 0) return false;
        const fingers = read(event);
        if (fingers.count > 1) started.current = fingers;
        return (
          fingers.count > 1 ||
          Math.hypot(fingers.x - from.x, fingers.y - from.y) >= slack
        );
      }}
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={begin}
      onResponderMove={move}
      onResponderRelease={end}
      onResponderTerminate={() => {
        gesture.current = null;
        started.current = null;
        bin.close();
        setHeld(null);
      }}
    >
      {box && now && (
        <>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Strings
              strings={strings}
              view={now}
              box={box}
              selected={picked?.kind === "string" ? picked.id : null}
            />
          </View>
          {placed.map((card) => {
            const { personId, person } = card;
            const isOn = picked?.kind === "card" && picked.id === personId;
            const others = connections.filter(
              ({ fromId, toId }) => fromId === personId || toId === personId,
            ).length;
            return (
              <View
                key={personId}
                pointerEvents="box-none"
                style={[styles.card, frameOf(now, box, card)]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={[
                    person.name,
                    person.kind === "group" && "Group",
                    others > 0 &&
                      `${others} ${others === 1 ? "connection" : "connections"}`,
                  ]
                    .filter(Boolean)
                    .join(". ")}
                  accessibilityState={{ selected: isOn }}
                  accessibilityActions={[
                    { name: "connect", label: "Connect to someone" },
                  ]}
                  onAccessibilityAction={() => onStart(personId)}
                  onPress={() => pick({ kind: "card", id: personId }, card)}
                >
                  <CardFace person={person} isOn={isOn} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Connect ${person.name}`}
                  accessibilityHint="Then tap someone else. Or drag from here to them."
                  hitSlop={{ left: 14, right: 14, top: 6, bottom: 14 }}
                  onPress={() => onStart(personId)}
                  style={styles.square}
                >
                  <Svg width={12} height={12} viewBox="0 0 6 6">
                    <Path
                      fill={theme.colors.onAccent}
                      d="M2 0h2v2h2v2h-2v2h-2v-2h-2v-2h2z"
                    />
                  </Svg>
                </Pressable>
              </View>
            );
          })}
          {strings.map(({ connection, middle }) => {
            const { x, y } = toScreen(now, box, middle);
            const isOn =
              picked?.kind === "string" && picked.id === connection.id;
            const { fromId, toId, points } = connection;
            return (
              <View
                key={connection.id}
                pointerEvents="box-none"
                style={[
                  styles.label,
                  {
                    left: x - labelWidth / 2,
                    top: y - labelHeight / 2,
                    transform: [{ scale: Math.max(now.zoom, 0.6) }],
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${nameOf(fromId)} ${points ? "to" : "and"} ${nameOf(toId)}: ${describeConnection(connection)}`}
                  accessibilityState={{ selected: isOn }}
                  hitSlop={9}
                  onPress={() =>
                    pick({ kind: "string", id: connection.id }, middle)
                  }
                  style={[
                    styles.words,
                    { borderColor: inkOf(theme)[colorOf(connection)] },
                    isOn && styles.faceOn,
                  ]}
                >
                  <InsideWindow value={true}>
                    <AppText
                      variant="small"
                      tone={isOn ? "onSelected" : "text"}
                      numberOfLines={2}
                      maxFontSizeMultiplier={1}
                      style={styles.name}
                    >
                      {stringLabel(connection)}
                    </AppText>
                  </InsideWindow>
                </Pressable>
              </View>
            );
          })}
          {looseCard && held && (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <LooseString
                from={toScreen(now, box, {
                  x: looseCard.x,
                  y: looseCard.y + cardSize.height / 2,
                })}
                to={toScreen(now, box, held.at)}
                box={box}
              />
            </View>
          )}
          <View style={styles.zoom}>
            {(
              [
                ["+", "Zoom in", () => nudge({ x: 0, y: 0, scale: 1.35 })],
                ["-", "Zoom out", () => nudge({ x: 0, y: 0, scale: 1 / 1.35 })],
                ["All", "Show every card", () => onView(fitBoard(cards, box))],
              ] as const
            ).map(([label, says, press]) => (
              <SmallButton
                key={label}
                label={label}
                accessibilityLabel={says}
                onPress={press}
              />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

/** On top of the board, where every point counts. */
export function SmallButton({
  label,
  accessibilityLabel = label,
  disabled,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.small,
        disabled && styles.dimmed,
        pressed && styles.pressed,
      ]}
    >
      <AppText
        variant="control"
        tone="onSurfaceRaised"
        maxFontSizeMultiplier={1.2}
        style={styles.smallLabel}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

function LooseString({
  from,
  to,
  box,
}: {
  from: BoardSpot;
  to: BoardSpot;
  box: Size;
}) {
  const { colors } = useTheme();
  return (
    <Svg width={box.width} height={box.height}>
      <Path
        d={`M${from.x} ${from.y}L${to.x} ${to.y}`}
        stroke={colors.accent}
        strokeWidth={4}
        strokeDasharray="8 6"
      />
      <Path fill={colors.accent} d={`M${to.x - 6} ${to.y - 6}h12v12h-12z`} />
    </Svg>
  );
}

/** The whole board to look at, without anything to touch. */
export function BoardPeek({
  cards,
  connections,
  height,
}: {
  cards: ShownCard[];
  connections: Connection[];
  height: number;
}) {
  const styles = useStyles(makeStyles);
  const [box, setBox] = useState<Size | null>(null);
  const view = box && fitBoard(cards, box);
  return (
    <View
      accessible={false}
      pointerEvents="none"
      onLayout={({ nativeEvent: { layout } }) =>
        setBox({ width: layout.width, height: layout.height })
      }
      style={[styles.peek, { height }]}
    >
      {box && view && (
        <>
          <Strings
            strings={shapeStrings(connections, cards)}
            view={view}
            box={box}
          />
          {cards.map((card) => (
            <View
              key={card.personId}
              style={[styles.card, frameOf(view, box, card)]}
            >
              <CardFace person={card.person} isOn={false} />
            </View>
          ))}
        </>
      )}
    </View>
  );
}

/** How far the arrow buttons move a card. */
export const cardStep = step;
/** About the room between two cards that were put down side by side. */
const [labelWidth, labelHeight] = [112, 60];

const makeStyles = (theme: Theme) => {
  const { colors } = theme;
  return StyleSheet.create({
    area: { flex: 1, overflow: "hidden", backgroundColor: colors.background },
    card: {
      position: "absolute",
      width: cardSize.width,
      height: cardSize.height,
    },
    face: {
      width: cardSize.width,
      height: cardSize.height,
      alignItems: "center",
      gap: space.xs,
      paddingTop: 6,
      paddingHorizontal: space.xs,
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.surface,
      boxShadow: `${shadowOffset}px ${shadowOffset}px 0px ${colors.shadow}`,
    },
    group: {
      borderWidth: 4,
      paddingTop: 4,
      paddingHorizontal: 2,
      borderStyle: "solid",
    },
    faceOn: { backgroundColor: colors.selected },
    nobody: {
      width: 58,
      height: 58,
      alignItems: "center",
      justifyContent: "center",
    },
    name: { textAlign: "center" },
    square: {
      position: "absolute",
      left: cardSize.width / 2 - 12,
      bottom: -12,
      width: 24,
      height: 24,
      alignItems: "center",
      justifyContent: "center",
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.accent,
    },
    label: {
      position: "absolute",
      width: labelWidth,
      height: labelHeight,
      alignItems: "center",
      justifyContent: "center",
    },
    words: {
      maxWidth: labelWidth,
      minHeight: 28,
      justifyContent: "center",
      paddingHorizontal: 6,
      borderWidth,
      backgroundColor: colors.surface,
    },
    zoom: {
      position: "absolute",
      right: space.sm,
      top: space.sm,
      gap: space.sm,
      zIndex: 2,
    },
    small: {
      minWidth: 46,
      minHeight: 44,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: space.xs,
      borderWidth,
      ...keyUp(theme, keyDepth),
      backgroundColor: colors.surfaceRaised,
    },
    smallLabel: { fontSize: 15 },
    dimmed: { opacity: 0.55 },
    pressed: { opacity: 0.6, ...keyDown(theme, keyDepth) },
    peek: {
      borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.background,
      overflow: "hidden",
    },
  });
};
