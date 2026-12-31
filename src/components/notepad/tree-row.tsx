/** One line in the folders. */

import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { TreeLine } from '@/domain/writing/notepad';
import { borderWidth, heavyBorder, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { holdMs, useShakeThenHold } from '@/components/touch/motion';
import type { MenuItem } from '@/components/ui/menu';
import { TreeSpot } from './tree-drag';

type RowProps = {
  line: TreeLine;
  depth: number;
  label: string;
  /** What it belongs to, for VoiceOver, where the lines can't be seen. */
  about?: string;
  count?: number;
  /** Whether a folder is open. Left out for a page. */
  fold?: boolean;
  /** The color of the shelf a game is on. Null is an empty one. */
  dot?: string | null;
  isNow?: boolean;
  isDone?: boolean;
  isMap?: boolean;
  isAction?: boolean;
  onPress: () => void;
  /** Opens the menu of something that stays where it is. */
  onHold?: () => void;
  /** It can be picked up and dragged. Holding still then opens its menu. */
  canMove?: boolean;
  /** That menu, and what else VoiceOver can do with it, because it can't drag. */
  onMenu?: () => void;
  moves?: MenuItem[];
};

const arrows = {
  shut: 'M2 0h1v7h-1zM3 1h1v5h-1zM4 2h1v3h-1zM5 3h1v1h-1z',
  open: 'M0 2h7v1h-7zM1 3h5v1h-5zM2 4h3v1h-3zM3 5h1v1h-1z',
};

/** One line of the folders. Arrows and lines only, as in other apps with folders. */
export function Row(props: RowProps) {
  const { line, label, fold, canMove } = props;
  return (
    <TreeSpot line={line} label={label} isShut={fold === false} canMove={canMove}>
      {(lift, isInto) => <RowFace {...props} lift={canMove ? lift : undefined} isInto={isInto} />}
    </TreeSpot>
  );
}

/** What a line looks like. */
function RowFace({
  depth,
  label,
  about,
  count,
  fold,
  dot,
  isNow,
  isDone,
  isMap,
  isAction,
  onPress,
  onHold,
  onMenu,
  moves = [],
  lift,
  isInto,
}: RowProps & { lift?: () => void; isInto: boolean }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const held = useShakeThenHold(onHold);
  const menu = onMenu ?? onHold;
  const isFolder = fold !== undefined;
  // What VoiceOver says, with what the eye sees from the picture and the indent.
  const words = [
    isAction ? label.replace('+ ', 'Add ') : label,
    isAction && about && `in ${about}`,
    isMap && 'map',
    isDone && 'done',
    isFolder && count !== undefined && `${count} ${count === 1 ? 'page' : 'pages'}`,
  ];
  return (
    <Animated.View style={held.style}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={words.filter(Boolean).join(', ')}
        accessibilityState={isFolder ? { expanded: fold } : { selected: Boolean(isNow) }}
        aria-expanded={fold}
        accessibilityActions={
          menu && [
            { name: 'menu', label: 'More actions' },
            ...moves.map((move) => ({ name: move.label, label: move.label })),
          ]
        }
        onAccessibilityAction={({ nativeEvent: { actionName } }) =>
          (moves.find((move) => move.label === actionName)?.onPress ?? menu)?.()
        }
        onPress={onPress}
        delayLongPress={holdMs}
        onLongPress={lift ?? held.hold}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        {isInto && <View testID="drop-folder" style={styles.into} />}
        {isNow && <View style={styles.now} />}
        {Array.from({ length: depth }, (_, at) => (
          <View key={at} style={styles.step}>
            {!isNow && <View style={styles.line} />}
          </View>
        ))}
        {isFolder && (
          <Svg width={14} height={14} viewBox="0 0 7 7" style={styles.arrow}>
            <Path fill={colors.textMuted} d={fold ? arrows.open : arrows.shut} />
          </Svg>
        )}
        {dot !== undefined && <View style={[styles.dot, { backgroundColor: dot ?? 'transparent' }]} />}
        <AppText
          numberOfLines={1}
          tone={isNow ? 'onAccent' : isAction ? 'link' : isDone ? 'textMuted' : 'text'}
          style={[styles.label, isDone && styles.done]}>
          {label}
        </AppText>
        {isFolder && !fold && count !== undefined && count > 0 && <AppText variant="small">{count}</AppText>}
      </Pressable>
    </Animated.View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    row: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.md,
    },
    pressed: { opacity: 0.6 },
    now: { position: 'absolute', left: 6, right: 6, top: 3, bottom: 3, backgroundColor: colors.accent },
    into: {
      position: 'absolute',
      left: 4,
      right: 4,
      top: 1,
      bottom: 1,
      borderWidth: heavyBorder,
      borderColor: colors.onBackground,
    },
    step: { width: 14, alignSelf: 'stretch' },
    line: {
      position: 'absolute',
      left: 6,
      top: 0,
      bottom: 0,
      width: borderWidth,
      backgroundColor: colors.panelLine,
    },
    arrow: { flexShrink: 0 },
    dot: { width: 12, height: 12, borderWidth, borderColor: colors.line },
    label: { flex: 1 },
    done: { textDecorationLine: 'line-through' },
  });
