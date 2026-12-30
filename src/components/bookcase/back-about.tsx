/** What a game is about, on the back of its box. */

import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { borderWidth, space } from '@/theme';
import { PrintedHeading } from './printed-heading';

type Props = {
  text: string;
  /** How many lines show before a tap shows the rest. */
  lines: number;
  isOpen: boolean;
  onToggle: () => void;
  /** The colors of a box around it, printed like the table of facts. Without it, a heading is above it. */
  frame?: { back: string; line: string; head: string };
  accent: string;
  ink: string;
};

/** A few lines of it, like the words on a real box. A tap shows all of it, and another only the start. */
export function BackAbout({ text, lines, isOpen, onToggle, frame, accent, ink }: Props) {
  return (
    <View
      style={frame ? [styles.box, { backgroundColor: frame.back, borderColor: frame.line }] : styles.free}>
      {frame ? (
        <View style={[styles.band, { backgroundColor: frame.line }]}>
          <AppText variant="small" accessibilityRole="header" style={{ color: frame.head }}>
            About
          </AppText>
        </View>
      ) : (
        <PrintedHeading words="What it’s about" color={accent} />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={text}
        accessibilityHint={isOpen ? 'Shows only the start' : 'Shows all of it'}
        accessibilityState={{ expanded: isOpen }}
        aria-expanded={isOpen}
        onPress={onToggle}
        style={({ pressed }) => [frame && styles.inside, pressed && styles.pressed]}>
        <AppText variant={frame && 'small'} numberOfLines={isOpen ? undefined : lines} style={{ color: ink }}>
          {isOpen ? text : text.replace(/\s+/g, ' ')}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  free: { gap: 5 },
  box: { flex: 1, borderWidth },
  band: { minHeight: 23, justifyContent: 'center', paddingHorizontal: space.sm },
  inside: { flexGrow: 1, padding: 6 },
  pressed: { opacity: 0.6 },
});
