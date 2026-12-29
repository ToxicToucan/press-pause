/** What a game is about, on the back of its box. */

import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';

type Props = {
  text: string;
  /** How many lines show before a tap shows the rest. */
  lines: number;
  accent: string;
  ink: string;
};

/** A few lines of it, like the words on a real box. A tap shows all of it, and another only the start. */
export function BackAbout({ text, lines, accent, ink }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <View>
      <AppText variant="label" accessibilityRole="header" style={{ color: accent }}>
        What it’s about
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={text}
        accessibilityHint={isOpen ? 'Shows only the start' : 'Shows all of it'}
        accessibilityState={{ expanded: isOpen }}
        aria-expanded={isOpen}
        onPress={() => setIsOpen(!isOpen)}
        style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <AppText numberOfLines={isOpen ? undefined : lines} style={{ color: ink }}>
          {isOpen ? text : text.replace(/\s+/g, ' ')}
        </AppText>
      </Pressable>
    </View>
  );
}
