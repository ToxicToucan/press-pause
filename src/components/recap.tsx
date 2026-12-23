import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeDay } from '@/domain/dates';
import type { RecapLine, RecapSection } from '@/domain/recap';
import { space } from '@/theme';

import { AppText } from './app-text';
import { writeEntry } from './entries';
import { writeStop } from './session-list';

/** What the player wrote last time, each line a way back to where they wrote it. */
export function RecapLines({ gameId, sections }: { gameId: string; sections: RecapSection[] }) {
  const open = ({ source }: RecapLine) =>
    source.kind === 'session' ? writeStop(gameId, source.id) : writeEntry({ id: gameId, entry: source.id });
  return sections.map((section) => (
    <View key={section.id}>
      <AppText variant="small" accessibilityRole="header">
        {section.label}
      </AppText>
      {section.lines.map((line) => {
        const day = line.source.kind === 'entry' ? describeDay(line.at) : null;
        const about = [line.count, day].filter(Boolean).join(' · ');
        return (
          <Pressable
            key={line.id}
            accessibilityRole="button"
            accessibilityLabel={[line.text, line.count, day && `Written ${day}`].filter(Boolean).join('. ')}
            accessibilityHint="Opens where you wrote it"
            onPress={() => open(line)}
            style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
            <AppText>{line.text}</AppText>
            {about !== '' && <AppText variant="small">{about}</AppText>}
          </Pressable>
        );
      })}
      {section.more > 0 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate({ pathname: '/game/[id]', params: { id: gameId } })}
          style={styles.line}>
          <AppText tone="link">{`See ${section.more} more`}</AppText>
        </Pressable>
      )}
    </View>
  ));
}

const styles = StyleSheet.create({
  line: { minHeight: 44, justifyContent: 'center', paddingVertical: space.xs },
  pressed: { opacity: 0.6 },
});
